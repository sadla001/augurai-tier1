import type { Prisma } from "@prisma/client";
import { ALERTS } from "./alert-config";
import { roundKg } from "./calculations";
import { todayIST } from "./dates";
import { feedStatus, HISTORY_COUNT, shedSignals, type Signal } from "./digest";

type DB = Prisma.TransactionClient;
export const submitted = { in: ["SUBMITTED", "LOCKED"] };
export const severityOrder = { CRITICAL: 0, WARNING: 1, INFO: 2 };

export async function averageUsage(db: DB, today = todayIST()) {
  // Single farm. Include today only once at least one shed has submitted.
  const days = await db.dailyReport.groupBy({
    by: ["date"], _sum: { feedUsedKg: true }, orderBy: { date: "desc" },
    where: { status: submitted, date: { lte: today, gte: new Date(+today - ALERTS.historyDays * 86400000) } },
  });
  const recent = days.filter(d => +days[0].date - +d.date < ALERTS.historyDays * 86400000);
  return recent.length ? roundKg(recent.reduce((sum, d) => sum + (d._sum.feedUsedKg ?? 0), 0) / recent.length) : 0;
}

// All callers run inside a SQLite write transaction. Keep a single active row
// per scope/type and don't reopen a manually acknowledged event on refresh.
async function sync(db: DB, farmId: string, shedId: string | null, date: Date, signals: Signal[]) {
  const scope = { farmId, shedId };
  const active = await db.alert.findMany({ where: { ...scope, status: "ACTIVE" } });
  for (const signal of signals) {
    const existing = active.find(a => a.type === signal.type);
    if (existing) {
      if (+existing.date > +date) continue;
      if (+existing.date !== +date || existing.message !== signal.message || existing.severity !== signal.severity) {
        await db.alert.update({ where: { id: existing.id }, data: { ...signal, date } });
      }
      continue;
    }
    const last = await db.alert.findFirst({
      where: { ...scope, type: signal.type }, orderBy: { createdAt: "desc" },
    });
    if (last?.acknowledgedById && +last.date >= +date && last.severity === signal.severity && last.message === signal.message) continue;
    await db.alert.create({ data: { ...scope, ...signal, date } });
  }
  // Shed observations require owner acknowledgement. Live stock and dispatch
  // conditions clear automatically, with the previous message kept in history.
  if (shedId === null) {
    const cleared = active.filter(a => !signals.some(s => s.type === a.type));
    if (cleared.length) await db.alert.updateMany({
      where: { id: { in: cleared.map(a => a.id) } },
      data: { status: "ACKNOWLEDGED", acknowledgedAt: new Date(), ackNote: "Cleared automatically: condition no longer applies." },
    });
  }
}

export async function checkShed(db: DB, shed: { id: string; name: string; farmId: string }, date: Date) {
  const rows = await db.dailyReport.findMany({
    where: { shedId: shed.id, date: { lte: date }, status: submitted },
    orderBy: { date: "desc" }, take: HISTORY_COUNT,
  });
  const signals = shedSignals(rows).map(s => ({ ...s, message: `${shed.name}: ${s.message}` }));
  if (signals.length) await sync(db, shed.farmId, shed.id, rows[0].date, signals);
}

export async function checkFarm(db: DB, farmId: string, today = todayIST()) {
  const avg = await averageUsage(db, today);
  const items = await db.feedItem.findMany({ where: { farmId }, orderBy: { name: "asc" } });
  const signals: Signal[] = [];
  // Ingredient usage is not tracked. As on the feed screen, estimate cover
  // against total farm consumption and group low items into one farm alert.
  const feed = items.map(item => ({ name: item.name, ...feedStatus(item.currentStockKg, avg) }));
  const low = feed.filter(f => f.status === "CRITICAL" || f.status === "WARNING");
  if (low.length) signals.push({
    type: "FEED_LOW", severity: low.some(f => f.status === "CRITICAL") ? "CRITICAL" : "WARNING",
    message: `Low feed stock: ${low.map(f => `${f.name} (${f.daysRemaining} days)`).join(", ")} — order feed.`,
  });
  const deficits = items.filter(i => i.currentStockKg < 0);
  if (deficits.length) signals.push({
    type: "STOCK_DEFICIT", severity: "WARNING",
    message: `Usage exceeds stock for ${deficits.map(i => i.name).join(", ")} — check receipts and possible leakage.`,
  });
  const pending = await db.sale.findMany({
    where: { farmId, priceStatus: "PENDING" }, select: { date: true }, orderBy: { date: "asc" },
  });
  const age = (date: Date) => Math.floor((+today - +date) / 86400000);
  const oldestDays = pending.length ? age(pending[0].date) : 0;
  const overdue = pending.filter(s => age(s.date) > ALERTS.pendingDays);
  if (overdue.length) signals.push({
    type: "PRICE_LOCK_PENDING", severity: "INFO",
    message: `${overdue.length} overdue egg dispatch${overdue.length === 1 ? "" : "es"} waiting for price lock, oldest ${oldestDays} days.`,
  });
  await sync(db, farmId, null, today, signals);
  return { feed, pendingPriceLocks: { count: pending.length, oldestDays } };
}

// Also reconcile on owner visits: older databases predate alerts, and a
// pending dispatch can age past the threshold without a new submission.
export async function refreshAlerts(db: DB, today = todayIST()) {
  const farm = await db.farm.findFirst({ select: { id: true, sheds: {
    where: { active: true }, select: { id: true, name: true, farmId: true },
  } } });
  if (!farm) return { feed: [], pendingPriceLocks: { count: 0, oldestDays: 0 } };
  for (const shed of farm.sheds) await checkShed(db, shed, today);
  return checkFarm(db, farm.id, today);
}

export async function activeAlerts(db: DB) {
  const rows = await db.alert.findMany({ where: { status: "ACTIVE" }, orderBy: { date: "desc" } });
  return rows.sort((a, b) => severityOrder[a.severity as Signal["severity"]] - severityOrder[b.severity as Signal["severity"]]);
}

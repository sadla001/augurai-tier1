import type { Prisma } from "@prisma/client";
import { submitted } from "./alerts";
import { feedPerBirdG, feedPerEggG, mortalityPct, productionPct, roundInr, roundKg } from "./calculations";
import { formatDateIST, parseDateIST, todayIST } from "./dates";

const DAY = 86400000;

export function reportRange(from?: string, to?: string) {
  const end = to === undefined ? todayIST() : parseDateIST(to);
  if (!end) return null;
  const start = from === undefined ? new Date(+end - 6 * DAY) : parseDateIST(from);
  if (!start || start > end || end > todayIST()) return null;
  return { gte: start, lte: end };
}
type Range = NonNullable<ReturnType<typeof reportRange>>;

export function dailyRows(db: Prisma.TransactionClient, date: Range) {
  return db.dailyReport.findMany({
    where: { date, status: submitted },
    select: {
      date: true, shed: { select: { name: true } }, flock: { select: { batchCode: true } }, status: true,
      openingBirds: true, mortality: true, closingBirds: true, eggsCollected: true, eggsDamaged: true,
      feedUsedKg: true, waterLitres: true, note: true,
    },
    orderBy: [{ date: "asc" }, { shed: { name: "asc" } }],
  });
}

export function saleRows(db: Prisma.TransactionClient, date: Range) {
  return db.sale.findMany({
    where: { date },
    select: {
      date: true, party: { select: { name: true } }, vehicleNo: true, eggsStandard: true, eggsJumbo: true,
      eggsSmall: true, eggsDamaged: true, totalEggs: true, priceStatus: true, ratePerEggInr: true, totalAmountInr: true,
    },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
}

type Reports = Awaited<ReturnType<typeof dailyRows>>;
type Sales = Awaited<ReturnType<typeof saleRows>>;

function metrics(r: Reports[number] | ReturnType<typeof emptyTotals>) {
  return {
    productionPct: productionPct(r.eggsCollected, r.closingBirds),
    mortalityPct: mortalityPct(r.mortality, r.openingBirds),
    feedPerBirdG: feedPerBirdG(r.feedUsedKg, r.closingBirds),
    feedPerEggG: feedPerEggG(r.feedUsedKg, r.eggsCollected),
  };
}

function emptyTotals() {
  return {
    entries: 0, openingBirds: 0, closingBirds: 0, mortality: 0, eggsCollected: 0,
    eggsDamaged: 0, feedUsedKg: 0, billableEggs: 0, pending: 0, lockedRevenueInr: 0,
  };
}

function summarize(reports: Reports, sales: Sales) {
  const totals = emptyTotals();
  // Summed bird-days weight the daily rates across sheds and dates.
  for (const r of reports) {
    totals.entries++;
    totals.openingBirds += r.openingBirds;
    totals.closingBirds += r.closingBirds;
    totals.mortality += r.mortality;
    totals.eggsCollected += r.eggsCollected;
    totals.eggsDamaged += r.eggsDamaged;
    totals.feedUsedKg += r.feedUsedKg;
  }
  for (const sale of sales) {
    totals.billableEggs += sale.totalEggs;
    if (sale.priceStatus === "LOCKED") totals.lockedRevenueInr += sale.totalAmountInr ?? 0;
    else totals.pending++;
  }
  totals.feedUsedKg = roundKg(totals.feedUsedKg);
  totals.lockedRevenueInr = roundInr(totals.lockedRevenueInr);
  return { ...totals, ...metrics(totals) };
}

export async function reportSummary(db: Prisma.TransactionClient, range: Range, weekly: boolean) {
  const reports = await dailyRows(db, range);
  const sales = await saleRows(db, range);
  const groups = new Map<number, { reports: Reports; sales: Sales }>();
  function group(date: Date) {
    // Stored IST midnight is still the previous UTC weekday: Sunday UTC = Monday IST.
    const start = weekly ? +date - date.getUTCDay() * DAY : +date;
    if (!groups.has(start)) groups.set(start, { reports: [], sales: [] });
    return groups.get(start)!;
  }
  for (const report of reports) group(report.date).reports.push(report);
  for (const sale of sales) group(sale.date).sales.push(sale);
  const periods = [...groups].sort(([a], [b]) => b - a).map(([start, rows]) => ({
    from: formatDateIST(new Date(Math.max(+range.gte, start))),
    to: formatDateIST(new Date(Math.min(+range.lte, start + (weekly ? 6 : 0) * DAY))),
    ...summarize(rows.reports, rows.sales),
  }));
  return { totals: summarize(reports, sales), periods };
}

type Cell = string | number | null;
function csv(rows: Cell[][]) {
  function encode(value: Cell) {
    if (value === null) return "";
    if (typeof value === "number") return String(value);
    // Free text (including notes and party names) must stay text in spreadsheets.
    const text = /^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
    return `"${text.replaceAll('"', '""')}"`;
  }
  return "\uFEFF" + rows.map(row => row.map(encode).join(",")).join("\r\n") + "\r\n";
}

export function dailyCsv(rows: Reports) {
  return csv([
    ["Date (IST)", "Shed", "Batch", "Status", "Opening birds", "Mortality", "Closing birds", "Eggs collected",
      "Eggs damaged", "Feed (kg)", "Water (L)", "Production (%)", "Mortality (%)", "Feed per bird (g)", "Feed per egg (g)", "Note"],
    ...rows.map(r => {
      const m = metrics(r);
      return [formatDateIST(r.date), r.shed.name, r.flock.batchCode, r.status, r.openingBirds, r.mortality,
        r.closingBirds, r.eggsCollected, r.eggsDamaged, r.feedUsedKg, r.waterLitres, m.productionPct,
        m.mortalityPct, m.feedPerBirdG, m.feedPerEggG, r.note];
    }),
  ]);
}

export function salesCsv(rows: Sales) {
  return csv([
    ["Date (IST)", "Buyer", "Vehicle", "Standard", "Jumbo", "Small", "Damaged", "Billable eggs",
      "Price status", "Rate per egg (INR)", "Locked revenue (INR)"],
    ...rows.map(s => [formatDateIST(s.date), s.party.name, s.vehicleNo, s.eggsStandard, s.eggsJumbo,
      s.eggsSmall, s.eggsDamaged, s.totalEggs, s.priceStatus, s.priceStatus === "LOCKED" ? s.ratePerEggInr : null,
      s.priceStatus === "LOCKED" ? s.totalAmountInr : null]),
  ]);
}

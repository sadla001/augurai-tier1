// src/app/api/owner/digest/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { formatDateIST, parseDateIST, yesterdayIST } from "@/lib/dates";
import { feedPerBirdG, mortalityPct, productionPct, roundInr } from "@/lib/calculations";
import { HISTORY_COUNT, shedStatus, type Signal } from "@/lib/digest";
import { activeAlerts, refreshAlerts, severityOrder } from "@/lib/alerts";

function handleError(e: unknown) {
  if (e instanceof Error) {
    const code = (e as Error & { code?: string }).code;
    if (code === "UNAUTHENTICATED") return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    if (code === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  console.error(e);
  return NextResponse.json({ error: "Server error" }, { status: 500 });
}

const SUBMITTED = ["SUBMITTED", "LOCKED"];

export async function GET(req: NextRequest) {
  try {
    await requireRole("OWNER");
    const dateStr = new URL(req.url).searchParams.get("date");
    const date = dateStr ? parseDateIST(dateStr) : yesterdayIST();
    if (!date) return NextResponse.json({ error: "Invalid date" }, { status: 400 });

    const farm = await prisma.farm.findFirst({ select: { name: true } });
    const sheds = await prisma.shed.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });

    const { feed, pendingPriceLocks, exceptions } = await prisma.$transaction(async tx => {
      const current = await refreshAlerts(tx);
      const alerts = await activeAlerts(tx);
      return { ...current, exceptions: alerts.map(a => ({
        severity: a.severity as Signal["severity"], message: a.message,
        type: a.type, shedId: a.shedId,
      })) };
    });
    let totalEggs = 0;
    let totalMortality = 0;
    let totalFeedKg = 0;
    let totalClosing = 0;

    const shedCards = [];
    for (const shed of sheds) {
      const report = await prisma.dailyReport.findFirst({
        where: { shedId: shed.id, date, status: { in: SUBMITTED } },
      });
      if (!report) {
        const message = `${shed.name}: no entry submitted for ${formatDateIST(date)}`;
        exceptions.push({ severity: "WARNING", message, type: "MISSING", shedId: shed.id });
        shedCards.push({
          id: shed.id,
          name: shed.name,
          status: "WARNING" as const,
          reasons: [message],
          variance: null,
          productionTrend: [],
          productionPct: null,
          mortality: null,
          mortalityPct: null,
          feedPerBirdG: null,
          closingBirds: null,
          reportStatus: "MISSING",
        });
        continue;
      }

      const previous = await prisma.dailyReport.findMany({
        where: { shedId: shed.id, date: { lt: date }, status: { in: SUBMITTED } },
        orderBy: { date: "desc" },
        take: HISTORY_COUNT - 1,
      });
      const { status, reasons, variance } = shedStatus([report, ...previous]);

      totalEggs += report.eggsCollected;
      totalMortality += report.mortality;
      totalFeedKg += report.feedUsedKg;
      totalClosing += report.closingBirds;

      shedCards.push({
        id: shed.id,
        name: shed.name,
        status,
        reasons,
        variance,
        productionTrend: [report, ...previous.slice(0, 6)].reverse().map(r => productionPct(r.eggsCollected, r.closingBirds)),
        productionPct: productionPct(report.eggsCollected, report.closingBirds),
        mortality: report.mortality,
        mortalityPct: mortalityPct(report.mortality, report.openingBirds),
        feedPerBirdG: feedPerBirdG(report.feedUsedKg, report.closingBirds),
        closingBirds: report.closingBirds,
        reportStatus: report.status,
      });
    }

    const lockedSalesThatDay = await prisma.sale.findMany({
      where: { date, priceStatus: "LOCKED" },
      select: { totalAmountInr: true },
    });
    const lockedRevenueInr = roundInr(
      lockedSalesThatDay.reduce((sum, s) => sum + (s.totalAmountInr ?? 0), 0)
    );

    const parties = await prisma.party.findMany({
      select: {
        openingOutstandingInr: true,
        sales: { where: { priceStatus: "LOCKED" }, select: { totalAmountInr: true } },
        payments: { select: { amountInr: true } },
      },
    });
    const totalOutstandingInr = roundInr(
      parties.reduce(
        (sum, p) =>
          sum +
          p.openingOutstandingInr +
          p.sales.reduce((s, sale) => s + (sale.totalAmountInr ?? 0), 0) -
          p.payments.reduce((s, pay) => s + pay.amountInr, 0),
        0
      )
    );

    exceptions.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

    return NextResponse.json({
      farmName: farm?.name,
      date: formatDateIST(date),
      totals: {
        eggs: totalEggs,
        productionPct: productionPct(totalEggs, totalClosing),
        mortality: totalMortality,
        mortalityPct: mortalityPct(totalMortality, totalClosing + totalMortality),
        feedPerBirdG: feedPerBirdG(totalFeedKg, totalClosing),
        feedUsedKg: Math.round(totalFeedKg * 1000) / 1000,
        lockedRevenueInr,
      },
      sheds: shedCards,
      exceptions,
      pendingPriceLocks,
      totalOutstandingInr,
      feed,
    });
  } catch (e) {
    return handleError(e);
  }
}

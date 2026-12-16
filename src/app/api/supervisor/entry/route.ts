// src/app/api/supervisor/entry/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { todayIST, yesterdayIST, parseDateIST, formatDateIST } from "@/lib/dates";
import { productionPct, mortalityPct, feedPerBirdG, roundKg } from "@/lib/calculations";
import { checkFarm, checkShed } from "@/lib/alerts";

async function handleError(e: unknown) {
  if (e instanceof Error) {
    const code = (e as Error & { code?: string }).code;
    if (code === "UNAUTHENTICATED") return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    if (code === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  console.error(e);
  return NextResponse.json({ error: "Server error" }, { status: 500 });
}

function assertIntGE(n: unknown, min: number, field: string): number {
  const v = Number(n);
  if (!Number.isInteger(v) || v < min) throw new Error(`${field} must be an integer >= ${min}`);
  return v;
}
function assertFloatGT(n: unknown, min: number, field: string): number {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= min) throw new Error(`${field} must be a number > ${min}`);
  return v;
}
function assertFloatGE(n: unknown, min: number, field: string): number {
  const v = Number(n);
  if (!Number.isFinite(v) || v < min) throw new Error(`${field} must be a number >= ${min}`);
  return v;
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireRole("SUPERVISOR");
    const url = new URL(req.url);
    const dateStr = url.searchParams.get("date");
    const date = dateStr ? parseDateIST(dateStr) : yesterdayIST();
    if (!date) return NextResponse.json({ error: "Invalid date" }, { status: 400 });

    const sheds = await prisma.shed.findMany({
      where: { active: true },
      select: {
        id: true,
        name: true,
        capacityBirds: true,
        flocks: {
          where: { type: "LAYER", status: "ACTIVE" },
          take: 1,
          orderBy: { startDate: "desc" },
          select: { id: true, currentBirds: true },
        },
      },
    });

    const reports = await prisma.dailyReport.findMany({
      where: { date, shedId: { in: sheds.map(s => s.id) } },
      select: { id: true, shedId: true, status: true, openingBirds: true, mortality: true, closingBirds: true, eggsCollected: true, eggsDamaged: true, feedUsedKg: true, waterLitres: true, note: true, enteredById: true, submittedAt: true },
    });
    const reportMap = new Map(reports.map(r => [r.shedId, r]));

    const prevClosing = new Map<string, number>();
    for (const s of sheds) {
      const prev = await prisma.dailyReport.findFirst({
        where: { shedId: s.id, date: { lt: date }, status: { in: ["SUBMITTED", "LOCKED"] } },
        orderBy: { date: "desc" },
        select: { closingBirds: true },
      });
      if (prev) prevClosing.set(s.id, prev.closingBirds);
    }

    const result = sheds
      .filter(s => s.flocks.length > 0)
      .map(s => {
        const flock = s.flocks[0];
        const report = reportMap.get(s.id) ?? null;
        const openingBirds = prevClosing.get(s.id) ?? report?.openingBirds ?? flock.currentBirds;
        return {
          id: s.id,
          name: s.name,
          capacityBirds: s.capacityBirds,
          flockId: flock.id,
          openingBirds,
          report,
        };
      });

    return NextResponse.json({ date: formatDateIST(date), sheds: result, supervisorId: session.userId });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole("SUPERVISOR");
    const body = await req.json();
    if (body.supervisorId && body.supervisorId !== session.userId) {
      return NextResponse.json({ error: "Sign in as the original supervisor to sync this draft." }, { status: 403 });
    }
    const { shedId, date: dateStr, mortality, eggsCollected, eggsDamaged, feedUsedKg, waterLitres, note, submit } = body as {
      shedId: string; date: string; mortality: number; eggsCollected: number; eggsDamaged: number; feedUsedKg: number; waterLitres?: number; note?: string; submit: boolean;
    };

    const date = parseDateIST(dateStr);
    if (!date) return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    const today = todayIST();
    if (date > today) return NextResponse.json({ error: "Date cannot be in the future" }, { status: 400 });
    if (typeof submit !== "boolean" || typeof shedId !== "string" || !shedId ||
        [mortality, eggsCollected, eggsDamaged, feedUsedKg].some(n => !Number.isFinite(n))) {
      return NextResponse.json({ error: "Enter the shed, mortality, eggs and feed used." }, { status: 400 });
    }

    const mortalityInt = assertIntGE(mortality, 0, "Mortality");
    const eggsCollectedInt = assertIntGE(eggsCollected, 0, "Eggs collected");
    const eggsDamagedInt = assertIntGE(eggsDamaged, 0, "Eggs damaged");
    const feedUsedKgNum = assertFloatGT(feedUsedKg, 0, "Feed used (kg)");
    const waterLitresNum = waterLitres != null ? assertFloatGE(waterLitres, 0, "Water (litres)") : null;

    const shed = await prisma.shed.findUnique({
      where: { id: shedId },
      select: { id: true, name: true, farmId: true, active: true, flocks: { where: { type: "LAYER", status: "ACTIVE" }, take: 1, orderBy: { startDate: "desc" }, select: { id: true, currentBirds: true } } },
    });
    if (!shed || !shed.active || shed.flocks.length === 0) return NextResponse.json({ error: "Shed not found or no active flock" }, { status: 404 });
    const flock = shed.flocks[0];

    const prevReport = await prisma.dailyReport.findFirst({
      where: { shedId, date: { lt: date }, status: { in: ["SUBMITTED", "LOCKED"] } },
      orderBy: { date: "desc" },
      select: { closingBirds: true },
    });
    const openingBirds = prevReport ? prevReport.closingBirds : flock.currentBirds;

    if (mortalityInt > openingBirds) return NextResponse.json({ error: `Mortality cannot exceed opening birds (${openingBirds})` }, { status: 400 });
    const closingBirds = openingBirds - mortalityInt;
    if (eggsCollectedInt > closingBirds * 2) return NextResponse.json({ error: `Eggs collected cannot exceed 2 × closing birds (${closingBirds * 2})` }, { status: 400 });

    const report = await prisma.$transaction(async tx => {
      const where = { shedId_date: { shedId, date } };
      const existing = await tx.dailyReport.findUnique({ where, select: { status: true } });
      if (existing && existing.status !== "DRAFT") return null;
      const data = {
        status: submit ? "SUBMITTED" : "DRAFT", openingBirds, mortality: mortalityInt, closingBirds,
        eggsCollected: eggsCollectedInt, eggsDamaged: eggsDamagedInt, feedUsedKg: roundKg(feedUsedKgNum),
        waterLitres: waterLitresNum, note: note?.trim() || null, enteredById: session.userId,
        submittedAt: submit ? new Date() : null,
      };
      const saved = await tx.dailyReport.upsert({
        where, create: { ...data, shedId, date, flockId: flock.id }, update: data,
      });
      if (!submit) return saved;
      const laterSubmitted = await tx.dailyReport.findFirst({
        where: { shedId, date: { gt: date }, status: { in: ["SUBMITTED", "LOCKED"] } },
        select: { id: true },
      });
      if (!laterSubmitted) {
        await tx.flock.update({ where: { id: flock.id }, data: { currentBirds: closingBirds } });
      }
      // Tier 1 has no ingredient split: charge the first configured item
      // (Maize in the demo). Keep deficits in the ledger, clamp only for display.
      const main = await tx.feedItem.findFirst({
        where: { farmId: shed.farmId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      if (main) await tx.feedItem.update({
        where: { id: main.id }, data: { currentStockKg: roundKg(main.currentStockKg - saved.feedUsedKg) },
      });
      await tx.auditLog.create({
        data: { userId: session.userId, action: "REPORT_SUBMIT", entity: "DailyReport", entityId: saved.id, afterJson: JSON.stringify(saved) },
      });
      await checkShed(tx, shed, date);
      await checkFarm(tx, shed.farmId, today);
      return saved;
    });
    if (!report) return NextResponse.json({ error: "Already submitted — ask the owner to unlock it." }, { status: 409 });

    const prodPct = productionPct(report.eggsCollected, report.closingBirds);
    const mortPct = mortalityPct(report.mortality, report.openingBirds);
    const feedBird = feedPerBirdG(Number(report.feedUsedKg), report.closingBirds);

    return NextResponse.json({
      ...report,
      productionPct: prodPct,
      mortalityPct: mortPct,
      feedPerBirdG: feedBird,
    });
  } catch (e) {
    if (e instanceof Error && (e.message.includes("must be") || e.message.includes("exceed"))) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    return handleError(e);
  }
}

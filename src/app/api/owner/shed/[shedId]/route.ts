// src/app/api/owner/shed/[shedId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { formatDateIST } from "@/lib/dates";
import { feedPerBirdG, mortalityPct, productionPct } from "@/lib/calculations";
import { shedStatus } from "@/lib/digest";

const SUBMITTED = ["SUBMITTED", "LOCKED"];

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ shedId: string }> }
) {
  try {
    await requireRole("OWNER");
    const { shedId } = await params;
    const shed = await prisma.shed.findUnique({
      where: { id: shedId },
      select: {
        id: true,
        name: true,
        capacityBirds: true,
        flocks: {
          where: { type: "LAYER", status: "ACTIVE" },
          take: 1,
          orderBy: { startDate: "desc" },
          select: { id: true, batchCode: true, startDate: true, currentBirds: true },
        },
      },
    });
    if (!shed) return NextResponse.json({ error: "Shed not found" }, { status: 404 });
    const flock = shed.flocks[0] ?? null;

    const reportsDesc = await prisma.dailyReport.findMany({
      where: { shedId, status: { in: SUBMITTED } },
      orderBy: { date: "desc" },
      take: 37,
    });
    const reports = reportsDesc.slice(0, 30).reverse();
    const days = reports.map((r) => ({
      date: formatDateIST(r.date),
      openingBirds: r.openingBirds,
      mortality: r.mortality,
      closingBirds: r.closingBirds,
      eggsCollected: r.eggsCollected,
      productionPct: productionPct(r.eggsCollected, r.closingBirds),
      mortalityPct: mortalityPct(r.mortality, r.openingBirds),
      feedPerBirdG: feedPerBirdG(r.feedUsedKg, r.closingBirds),
    }));

    const current = shedStatus(reportsDesc);

    return NextResponse.json({
      shed: { id: shed.id, name: shed.name, capacityBirds: shed.capacityBirds },
      flock: flock
        ? {
            batchCode: flock.batchCode,
            currentBirds: flock.currentBirds,
            ageWeeks: Math.max(
              0,
              Math.floor((Date.now() - flock.startDate.getTime()) / (7 * 86400000))
            ),
          }
        : null,
      status: current.status,
      reasons: current.reasons,
      days,
      ledger: days.map((d) => ({
        date: d.date,
        opening: d.openingBirds,
        mortality: d.mortality,
        closing: d.closingBirds,
      })),
    });
  } catch (e) {
    if (e instanceof Error) {
      const code = (e as Error & { code?: string }).code;
      if (code === "UNAUTHENTICATED") return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
      if (code === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error(e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

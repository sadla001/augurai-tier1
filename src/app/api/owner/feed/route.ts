// src/app/api/owner/feed/route.ts
import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseDateIST, formatDateIST, todayIST } from "@/lib/dates";
import { feedStatus } from "@/lib/digest";
import { averageUsage, checkFarm } from "@/lib/alerts";
import type { FeedItem } from "@prisma/client";
import { roundInr, roundKg } from "@/lib/calculations";


function present(item: FeedItem, avg: number) {
  const { id, name, unit, reorderThresholdDays } = item;
  return { id, name, unit, reorderThresholdDays, ...feedStatus(item.currentStockKg, avg) };
}

export async function GET() {
  try {
    await requireRole("OWNER");
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.code === "UNAUTHENTICATED" ? 401 : 403 });
  }


  const items = await prisma.feedItem.findMany({
    include: { receipts: { orderBy: { date: "desc" }, take: 20 } },
    orderBy: { name: "asc" },
  });

  const avgDailyUsageKg = await averageUsage(prisma);

  const receipts = items.flatMap((item) =>
    item.receipts.map((r) => ({
      id: r.id,
      feedItemId: item.id,
      feedItemName: item.name,
      date: formatDateIST(r.date),
      partyName: r.partyName,
      vehicleNo: r.vehicleNo,
      qtyKg: r.qtyKg,
      totalCostInr: r.totalCostInr,
    }))
  ).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);

  return NextResponse.json({
    items: items.map(item => present(item, avgDailyUsageKg)),
    avgDailyUsageKg,
    receipts,
  });
}

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireRole("OWNER");
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.code === "UNAUTHENTICATED" ? 401 : 403 });
  }


  const body = await req.json();
  const { action } = body;

  if (action === "receipt") {
    const { feedItemId, date, partyName, vehicleNo, qtyKg, totalCostInr } = body;
    if (!feedItemId || !date || !partyName?.trim() || typeof qtyKg !== "number" || qtyKg <= 0) {
      return NextResponse.json({ error: "Invalid receipt data" }, { status: 400 });
    }
    const parsed = parseDateIST(date);
    if (!parsed || parsed > todayIST()) return NextResponse.json({ error: "Invalid or future date" }, { status: 400 });

    const item = await prisma.feedItem.findFirst({ where: { id: feedItemId } });
    if (!item) return NextResponse.json({ error: "Feed item not found" }, { status: 404 });

    const receipt = await prisma.$transaction(async (tx) => {
      const r = await tx.feedReceipt.create({
        data: {
          feedItemId,
          date: parsed,
          partyName: partyName.trim(),
          vehicleNo: vehicleNo?.trim() || null,
          qtyKg: roundKg(qtyKg),
          totalCostInr: totalCostInr != null ? roundInr(totalCostInr) : null,
          enteredById: session.userId,
        },
      });
      await tx.feedItem.update({
        where: { id: feedItemId },
        data: { currentStockKg: { increment: roundKg(qtyKg) } },
      });
      await tx.auditLog.create({
        data: {
          userId: session.userId,
          action: "FEED_RECEIPT",
          entity: "FeedReceipt",
          entityId: r.id,
          afterJson: JSON.stringify(r),
        },
      });
      await checkFarm(tx, item.farmId);
      return r;
    });

    const updated = await prisma.feedItem.findUnique({ where: { id: feedItemId } });
    return NextResponse.json({ item: present(updated!, await averageUsage(prisma)), receipt });
  }

  if (action === "adjust") {
    const { feedItemId, currentStockKg } = body;
    if (!feedItemId || typeof currentStockKg !== "number" || currentStockKg < 0) {
      return NextResponse.json({ error: "Invalid adjustment data" }, { status: 400 });
    }
    const item = await prisma.feedItem.findFirst({ where: { id: feedItemId } });
    if (!item) return NextResponse.json({ error: "Feed item not found" }, { status: 404 });

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.feedItem.update({
        where: { id: feedItemId },
        data: { currentStockKg: roundKg(currentStockKg) },
      });
      await tx.auditLog.create({
        data: {
          userId: session.userId,
          action: "FEED_ADJUST",
          entity: "FeedItem",
          entityId: feedItemId,
          afterJson: JSON.stringify({ currentStockKg: u.currentStockKg }),
        },
      });
      await checkFarm(tx, item.farmId);
      return u;
    });

    return NextResponse.json({ item: present(updated, await averageUsage(prisma)) });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

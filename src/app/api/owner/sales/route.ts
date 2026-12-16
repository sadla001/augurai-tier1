// src/app/api/owner/sales/route.ts
import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseDateIST, formatDateIST, todayIST } from "@/lib/dates";
import { roundInr, salePrice } from "@/lib/calculations";
import { checkFarm } from "@/lib/alerts";

function computeOutstanding(opening: number, lockedSales: number, payments: number) {
  return roundInr(opening + lockedSales - payments);
}

export async function GET() {
  try {
    await requireRole("OWNER");
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.code === "UNAUTHENTICATED" ? 401 : 403 });
  }

  const farm = await prisma.farm.findFirst({ select: { id: true } });
  if (!farm) return NextResponse.json({ sales: [], parties: [], totalOutstandingInr: 0, pendingCount: 0 });
  return NextResponse.json(await loadSales(farm.id));
}

async function loadSales(farmId: string) {
  const today = todayIST();

  const sales = await prisma.sale.findMany({
    where: { farmId },
    orderBy: { date: "desc" },
    include: { party: { select: { id: true, name: true } }, payments: { select: { amountInr: true } } },
  });

  const parties = await prisma.party.findMany({
    where: { farmId },
    include: {
      sales: { where: { priceStatus: "LOCKED" }, select: { totalAmountInr: true } },
      payments: { select: { amountInr: true } },
    },
    orderBy: { name: "asc" },
  });

  const salesOut = sales.map(s => {
    const paid = s.payments.reduce((sum, p) => sum + p.amountInr, 0);
    const age = Math.floor((today.getTime() - s.date.getTime()) / 86400000);
    return {
      id: s.id,
      date: formatDateIST(s.date),
      partyId: s.partyId,
      partyName: s.party.name,
      vehicleNo: s.vehicleNo,
      eggsStandard: s.eggsStandard,
      eggsJumbo: s.eggsJumbo,
      eggsSmall: s.eggsSmall,
      eggsDamaged: s.eggsDamaged,
      totalEggs: s.totalEggs,
      priceStatus: s.priceStatus,
      ratePerEggInr: s.ratePerEggInr,
      totalAmountInr: s.totalAmountInr,
      paidInr: roundInr(paid),
      ageDays: age,
    };
  });

  const partiesOut = parties.map(p => {
    const lockedTotal = p.sales.reduce((sum, s) => sum + (s.totalAmountInr || 0), 0);
    const paidTotal = p.payments.reduce((sum, pay) => sum + pay.amountInr, 0);
    const outstanding = computeOutstanding(p.openingOutstandingInr, lockedTotal, paidTotal);
    return {
      id: p.id,
      name: p.name,
      type: p.type,
      phone: p.phone,
      outstandingInr: outstanding,
    };
  });

  const totalOutstandingInr = roundInr(partiesOut.reduce((sum, p) => sum + p.outstandingInr, 0));
  const pendingCount = salesOut.filter((s) => s.priceStatus === "PENDING").length;

  return { sales: salesOut, parties: partiesOut, totalOutstandingInr, pendingCount };
}

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireRole("OWNER");
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.code === "UNAUTHENTICATED" ? 401 : 403 });
  }

  const farm = await prisma.farm.findFirst({ select: { id: true } });
  if (!farm) return NextResponse.json({ error: "Set up the farm first." }, { status: 400 });
  const farmId = farm.id;
  const body = await req.json();
  const { action } = body;

  if (action === "dispatch") {
    const { date, partyId, vehicleNo, eggsStandard, eggsJumbo, eggsSmall, eggsDamaged } = body;
    if (!date || !partyId ||
        typeof eggsStandard !== "number" || eggsStandard < 0 ||
        typeof eggsJumbo !== "number" || eggsJumbo < 0 ||
        typeof eggsSmall !== "number" || eggsSmall < 0 ||
        typeof eggsDamaged !== "number" || eggsDamaged < 0) {
      return NextResponse.json({ error: "Invalid dispatch data" }, { status: 400 });
    }
    const parsed = parseDateIST(date);
    if (!parsed || parsed > todayIST()) return NextResponse.json({ error: "Invalid or future date" }, { status: 400 });

    const party = await prisma.party.findFirst({ where: { id: partyId, farmId } });
    if (!party) return NextResponse.json({ error: "Party not found" }, { status: 404 });

    const totalEggs = eggsStandard + eggsJumbo + eggsSmall;
    if (totalEggs <= 0) return NextResponse.json({ error: "Total eggs must be > 0" }, { status: 400 });

    const sale = await prisma.$transaction(async (tx) => {
      const s = await tx.sale.create({
        data: {
          farmId,
          date: parsed,
          partyId,
          vehicleNo: vehicleNo?.trim() || null,
          eggsStandard,
          eggsJumbo,
          eggsSmall,
          eggsDamaged,
          totalEggs,
          priceStatus: "PENDING",
          enteredById: session.userId,
        },
      });
      await tx.auditLog.create({
        data: { userId: session.userId, action: "SALE_DISPATCH", entity: "Sale", entityId: s.id, afterJson: JSON.stringify(s) },
      });
      await checkFarm(tx, farmId);
      return s;
    });

    return NextResponse.json({ sale: { ...sale, date: formatDateIST(sale.date) }, ...await loadSales(farmId) });
  }

  if (action === "lock") {
    const { saleId, ratePerEggInr, totalAmountInr } = body;
    if (!saleId) return NextResponse.json({ error: "saleId required" }, { status: 400 });
    const hasRate = typeof ratePerEggInr === "number" && ratePerEggInr > 0;
    const hasTotal = typeof totalAmountInr === "number" && totalAmountInr > 0;
    if (hasRate === hasTotal) return NextResponse.json({ error: "Provide exactly one of ratePerEggInr or totalAmountInr (>0)" }, { status: 400 });

    const sale = await prisma.sale.findFirst({ where: { id: saleId, farmId } });
    if (!sale) return NextResponse.json({ error: "Sale not found" }, { status: 404 });
    if (sale.priceStatus === "LOCKED") return NextResponse.json({ error: "Already locked" }, { status: 409 });

    const price = salePrice(sale.totalEggs, hasRate ? "rate" : "total", hasRate ? ratePerEggInr : totalAmountInr);
    if (!price) return NextResponse.json({ error: "Invalid price" }, { status: 400 });

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.sale.updateMany({
        where: { id: saleId, priceStatus: "PENDING" },
        data: { priceStatus: "LOCKED", ...price },
      });
      if (!result.count) return null;
      await tx.auditLog.create({
        data: { userId: session.userId, action: "PRICE_LOCK", entity: "Sale", entityId: saleId, afterJson: JSON.stringify(price) },
      });
      await checkFarm(tx, farmId);
      return tx.sale.findUniqueOrThrow({ where: { id: saleId } });
    });
    if (!updated) return NextResponse.json({ error: "Already locked" }, { status: 409 });
    return NextResponse.json({ sale: { ...updated, date: formatDateIST(updated.date) }, ...await loadSales(farmId) });
  }

  if (action === "payment") {
    const { partyId, saleId, date, amountInr, mode, note } = body;
    if (!partyId || !date || typeof amountInr !== "number" || amountInr <= 0 || !["CASH", "BANK"].includes(mode)) {
      return NextResponse.json({ error: "Invalid payment data" }, { status: 400 });
    }
    const parsed = parseDateIST(date);
    if (!parsed || parsed > todayIST()) return NextResponse.json({ error: "Invalid or future date" }, { status: 400 });

    const party = await prisma.party.findFirst({ where: { id: partyId, farmId } });
    if (!party) return NextResponse.json({ error: "Party not found" }, { status: 404 });

    if (saleId) {
      const sale = await prisma.sale.findFirst({ where: { id: saleId, farmId, partyId } });
      if (!sale) return NextResponse.json({ error: "Sale not found for this party" }, { status: 404 });
    }

    const payment = await prisma.$transaction(async (tx) => {
      const p = await tx.payment.create({
        data: { saleId: saleId || null, partyId, date: parsed, amountInr: roundInr(amountInr), mode, note: note?.trim() || null },
      });
      await tx.auditLog.create({
        data: { userId: session.userId, action: "PAYMENT", entity: "Payment", entityId: p.id, afterJson: JSON.stringify(p) },
      });
      return p;
    });

    return NextResponse.json({ payment: { ...payment, date: formatDateIST(payment.date) }, ...await loadSales(farmId) });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

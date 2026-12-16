// src/app/api/owner/setup/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

async function handleError(e: unknown) {
  if (e instanceof Error) {
    const code = (e as Error & { code?: string }).code;
    if (code === "UNAUTHENTICATED") return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    if (code === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (e instanceof Error && "code" in e && (e as { code: string }).code === "P2002") {
    return NextResponse.json({ error: "Already exists" }, { status: 409 });
  }
  console.error(e);
  return NextResponse.json({ error: "Server error" }, { status: 500 });
}

function assertFiniteNonNegative(n: unknown, field: string): number {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) throw new Error(`${field} must be a non-negative number`);
  return v;
}
function assertNonEmptyString(s: unknown, field: string): string {
  const v = String(s ?? "").trim();
  if (!v) throw new Error(`${field} is required`);
  return v;
}

async function loadSetupData() {
  const [farm, sheds, feedItems, parties, users] = await Promise.all([
    prisma.farm.findFirst({ select: { id: true, name: true, location: true } }),
    prisma.shed.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        capacityBirds: true,
        active: true,
        flocks: {
          where: { type: "LAYER", status: "ACTIVE" },
          take: 1,
          orderBy: { startDate: "desc" },
          select: { id: true, batchCode: true, initialBirds: true, currentBirds: true, ageWeeksAtStart: true, startDate: true },
        },
      },
    }),
    prisma.feedItem.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, currentStockKg: true, reorderThresholdDays: true } }),
    prisma.party.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, type: true, phone: true, openingOutstandingInr: true } }),
    prisma.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, phone: true, role: true, active: true } }),
  ]);
  return { farm, sheds, feedItems, parties, users };
}

export async function GET() {
  try {
    await requireRole("OWNER");
    const data = await loadSetupData();
    return NextResponse.json(data);
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole("OWNER");
    const body = await req.json();
    const { action, ...fields } = body as { action: string } & Record<string, unknown>;

    let result: unknown = null;
    const farm = await prisma.farm.findFirst();
    const requireFarmId = () => {
      if (!farm) throw new Error("Create the farm first (Farm section above)");
      return farm.id;
    };

    switch (action) {
      case "updateFarm": {
        const name = assertNonEmptyString(fields.name, "Farm name");
        const location = assertNonEmptyString(fields.location, "Location");
        const existingFarm = await prisma.farm.findFirst();
        result = existingFarm
          ? await prisma.farm.update({
              where: { id: existingFarm.id },
              data: { name, location },
              select: { id: true, name: true, location: true },
            })
          : await prisma.farm.create({
              data: { name, location },
              select: { id: true, name: true, location: true },
            });
        break;
      }
      case "createShed": {
        const name = assertNonEmptyString(fields.name, "Shed name");
        const capacityBirds = assertFiniteNonNegative(fields.capacityBirds, "Capacity");
        result = await prisma.shed.create({
          data: { farmId: requireFarmId(), name, capacityBirds: Math.round(capacityBirds), active: true },
          select: { id: true, name: true, capacityBirds: true, active: true },
        });
        break;
      }
      case "updateShed": {
        const shedId = assertNonEmptyString(fields.shedId, "Shed ID");
        const name = assertNonEmptyString(fields.name, "Shed name");
        const capacityBirds = assertFiniteNonNegative(fields.capacityBirds, "Capacity");
        const active = Boolean(fields.active);
        result = await prisma.shed.update({
          where: { id: shedId },
          data: { name, capacityBirds: Math.round(capacityBirds), active },
          select: { id: true, name: true, capacityBirds: true, active: true },
        });
        break;
      }
      case "setFlockOpening": {
        const shedId = assertNonEmptyString(fields.shedId, "Shed ID");
        const batchCode = assertNonEmptyString(fields.batchCode, "Batch code");
        const initialBirds = assertFiniteNonNegative(fields.initialBirds, "Initial birds");
        const currentBirds = assertFiniteNonNegative(fields.currentBirds, "Current birds");
        const ageWeeks = assertFiniteNonNegative(fields.ageWeeks, "Age weeks");
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - ageWeeks * 7);

        const existing = await prisma.flock.findFirst({
          where: { shedId, type: "LAYER", status: "ACTIVE" },
          orderBy: { startDate: "desc" },
        });

        if (existing) {
          result = await prisma.flock.update({
            where: { id: existing.id },
            data: { batchCode, initialBirds: Math.round(initialBirds), currentBirds: Math.round(currentBirds), ageWeeksAtStart: Math.round(ageWeeks), startDate },
            select: { id: true, batchCode: true, initialBirds: true, currentBirds: true, ageWeeksAtStart: true, startDate: true },
          });
        } else {
          result = await prisma.flock.create({
            data: { shedId, type: "LAYER", status: "ACTIVE", batchCode, initialBirds: Math.round(initialBirds), currentBirds: Math.round(currentBirds), ageWeeksAtStart: Math.round(ageWeeks), startDate },
            select: { id: true, batchCode: true, initialBirds: true, currentBirds: true, ageWeeksAtStart: true, startDate: true },
          });
        }
        break;
      }
      case "createFeedItem": {
        const name = assertNonEmptyString(fields.name, "Feed item name");
        const currentStockKg = assertFiniteNonNegative(fields.currentStockKg, "Current stock (kg)");
        const reorderThresholdDays = assertFiniteNonNegative(fields.reorderThresholdDays, "Reorder threshold (days)");
        result = await prisma.feedItem.create({
          data: { farmId: requireFarmId(), name, currentStockKg, reorderThresholdDays: Math.round(reorderThresholdDays) },
          select: { id: true, name: true, currentStockKg: true, reorderThresholdDays: true },
        });
        break;
      }
      case "updateFeedItem": {
        const feedItemId = assertNonEmptyString(fields.feedItemId, "Feed item ID");
        const currentStockKg = assertFiniteNonNegative(fields.currentStockKg, "Current stock (kg)");
        const reorderThresholdDays = assertFiniteNonNegative(fields.reorderThresholdDays, "Reorder threshold (days)");
        result = await prisma.feedItem.update({
          where: { id: feedItemId },
          data: { currentStockKg, reorderThresholdDays: Math.round(reorderThresholdDays) },
          select: { id: true, name: true, currentStockKg: true, reorderThresholdDays: true },
        });
        break;
      }
      case "createParty": {
        const name = assertNonEmptyString(fields.name, "Party name");
        const type = assertNonEmptyString(fields.type, "Type");
        if (type !== "BUYER" && type !== "SUPPLIER") throw new Error("Type must be BUYER or SUPPLIER");
        const phone = String(fields.phone ?? "").trim() || null;
        const openingOutstandingInr = assertFiniteNonNegative(fields.openingOutstandingInr, "Opening outstanding");
        result = await prisma.party.create({
          data: { farmId: requireFarmId(), name, type, phone, openingOutstandingInr },
          select: { id: true, name: true, type: true, phone: true, openingOutstandingInr: true },
        });
        break;
      }
      case "updateParty": {
        const partyId = assertNonEmptyString(fields.partyId, "Party ID");
        const openingOutstandingInr = assertFiniteNonNegative(fields.openingOutstandingInr, "Opening outstanding");
        result = await prisma.party.update({
          where: { id: partyId },
          data: { openingOutstandingInr },
          select: { id: true, name: true, type: true, phone: true, openingOutstandingInr: true },
        });
        break;
      }
      case "createSupervisor": {
        const name = assertNonEmptyString(fields.name, "Name");
        const phone = assertNonEmptyString(fields.phone, "Phone");
        const password = assertNonEmptyString(fields.password, "Password");
        const { hashPassword } = await import("@/lib/auth");
        const passwordHash = await hashPassword(password);
        result = await prisma.user.create({
          data: { name, phone, passwordHash, role: "SUPERVISOR", active: true },
          select: { id: true, name: true, phone: true, role: true, active: true },
        });
        break;
      }
      case "resetPassword": {
        const userId = assertNonEmptyString(fields.userId, "User ID");
        const password = assertNonEmptyString(fields.password, "Password");
        const { hashPassword } = await import("@/lib/auth");
        const passwordHash = await hashPassword(password);
        result = await prisma.user.update({
          where: { id: userId },
          data: { passwordHash },
          select: { id: true, name: true, phone: true, role: true, active: true },
        });
        break;
      }
      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }

    await prisma.auditLog.create({
      data: {
        userId: session.userId,
        action,
        entity: action.replace(/^(create|update|set|reset)/, "").replace(/([A-Z])/g, "_$1").toLowerCase(),
        entityId: typeof result === "object" && result && "id" in result ? String((result as { id: string }).id) : "",
        afterJson: JSON.stringify(result),
      },
    });

    const data = await loadSetupData();
    return NextResponse.json(data);
  } catch (e) {
    if (e instanceof Error && (e.message.includes("must be") || e.message.includes("required") || e.message.includes("Type must") || e.message.includes("Create the farm first"))) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    if (e instanceof Error && "code" in e && (e as { code: string }).code === "P2002") {
      return NextResponse.json({ error: "Already exists" }, { status: 409 });
    }
    return handleError(e);
  }
}

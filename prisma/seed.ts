// prisma/seed.ts
// AUGURAI Tier 1 — Deterministic seed for SQLite demo
// Run: npx prisma db seed
// Uses bcryptjs for password hashing (npm i bcryptjs @types/bcryptjs)

import { PrismaClient, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { refreshAlerts } from "../src/lib/alerts";

// Fixed seed for reproducible "random" data
const SEED = 123456789;
let seedState = SEED;
function seededRandom(): number {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}
function seededInt(min: number, max: number): number {
  return Math.floor(seededRandom() * (max - min + 1)) + min;
}
function seededFloat(min: number, max: number, dp = 3): number {
  const val = seededRandom() * (max - min) + min;
  return Math.round(val * 10 ** dp) / 10 ** dp;
}

// Date helpers — all dates at midnight Asia/Kolkata (UTC+5:30)
function midnightIST(daysAgo: number): Date {
  // Today's calendar date in Asia/Kolkata, at 00:00 IST, minus daysAgo.
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const istMidnightUtcMs =
    Date.UTC(get("year"), get("month") - 1, get("day") - daysAgo) - 5.5 * 60 * 60 * 1000;
  return new Date(istMidnightUtcMs);
}
function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

async function resetLocalDemo(prisma: Prisma.TransactionClient) {
  if (process.env.RENDER || process.env.NODE_ENV === "production" ||
      process.env.DATABASE_URL?.startsWith("file:/var/data/")) {
    throw new Error("Demo reset is disabled for hosted databases.");
  }
  await prisma.auditLog.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.party.deleteMany();
  await prisma.feedReceipt.deleteMany();
  await prisma.feedItem.deleteMany();
  await prisma.dailyReport.deleteMany();
  await prisma.flock.deleteMany();
  await prisma.shed.deleteMany();
  await prisma.farm.deleteMany();
  await prisma.user.deleteMany();
  console.log("  ✓ Cleared existing data");
  await populateDemo(prisma, "owner123", "super123");
}

// The hosted bootstrap uses only this insert-only path, in one transaction.
export async function populateDemo(prisma: Prisma.TransactionClient, ownerPass: string, supervisorPass: string) {
  seedState = SEED;
  console.log("🌱 Seeding AUGURAI Tier 1 demo data...");
  // ============================================================
  // 2. USERS (demo logins)
  // ============================================================
  const ownerPassword = await hashPassword(ownerPass);
  const supervisorPassword = await hashPassword(supervisorPass);

  const owner = await prisma.user.create({
    data: {
      name: "Rajesh Kumar (Owner)",
      phone: "9876543210",
      passwordHash: ownerPassword,
      role: "OWNER",
      active: true,
    },
  });

  const supervisor = await prisma.user.create({
    data: {
      name: "Amit Singh (Supervisor)",
      phone: "9876543211",
      passwordHash: supervisorPassword,
      role: "SUPERVISOR",
      active: true,
    },
  });
  console.log("  ✓ Created users");

  // ============================================================
  // 3. FARM & SHEDS
  // ============================================================
  const farm = await prisma.farm.create({
    data: {
      name: "Green Valley Poultry Farm",
      location: "Karnal, Haryana",
      sheds: {
        create: [
          {
            name: "Shed A",
            capacityBirds: 8000,
            active: true,
          },
          {
            name: "Shed B",
            capacityBirds: 10000,
            active: true,
          },
          {
            name: "Shed C",
            capacityBirds: 6000,
            active: true,
          },
        ],
      },
    },
    include: { sheds: true },
  });

  const [shed1, shed2, shed3] = farm.sheds;
  console.log("  ✓ Created farm and 3 sheds");

  // ============================================================
  // 4. FLOCKS (ages: 28, 42, 55 weeks at start of 60-day window)
  // ============================================================
  const today = midnightIST(0);

  const flock1 = await prisma.flock.create({
    data: {
      shedId: shed1.id,
      type: "LAYER",
      batchCode: "GV-LAY-2024-001",
      startDate: addDays(today, -28 * 7), // 28 weeks ago
      initialBirds: 8000,
      currentBirds: 7850,
      ageWeeksAtStart: 0,
      status: "ACTIVE",
    },
  });

  const flock2 = await prisma.flock.create({
    data: {
      shedId: shed2.id,
      type: "LAYER",
      batchCode: "GV-LAY-2024-002",
      startDate: addDays(today, -42 * 7), // 42 weeks ago
      initialBirds: 10000,
      currentBirds: 9600,
      ageWeeksAtStart: 0,
      status: "ACTIVE",
    },
  });

  const flock3 = await prisma.flock.create({
    data: {
      shedId: shed3.id,
      type: "LAYER",
      batchCode: "GV-LAY-2024-003",
      startDate: addDays(today, -55 * 7), // 55 weeks ago
      initialBirds: 6000,
      currentBirds: 5700,
      ageWeeksAtStart: 0,
      status: "ACTIVE",
    },
  });
  console.log("  ✓ Created 3 flocks");

  // ============================================================
  // 5. FEED ITEMS & RECEIPTS
  // ============================================================
  // Maize: ~6 days remaining at current consumption
  // Soya: healthy stock
  // Layer Mash: healthy stock
  const maize = await prisma.feedItem.create({
    data: {
      farmId: farm.id,
      name: "Maize",
      unit: "kg",
      currentStockKg: 18000, // ~6 days at ~3000 kg/day across 3 sheds
      reorderThresholdDays: 7,
    },
  });

  const soya = await prisma.feedItem.create({
    data: {
      farmId: farm.id,
      name: "Soya DOC",
      unit: "kg",
      currentStockKg: 45000,
      reorderThresholdDays: 7,
    },
  });

  const layerMash = await prisma.feedItem.create({
    data: {
      farmId: farm.id,
      name: "Layer Mash",
      unit: "kg",
      currentStockKg: 48000,
      reorderThresholdDays: 7,
    },
  });
  console.log("  ✓ Created feed items");

  // Feed receipts (last 30 days)
  const feedReceiptsData = [
    { feedItemId: maize.id, daysAgo: 25, qtyKg: 15000, partyName: "Agro Traders", vehicleNo: "HR-01-AB-1234", totalCostInr: 345000 },
    { feedItemId: soya.id, daysAgo: 20, qtyKg: 10000, partyName: "Protein Supplies", vehicleNo: "HR-02-CD-5678", totalCostInr: 480000 },
    { feedItemId: layerMash.id, daysAgo: 15, qtyKg: 20000, partyName: "Feed Mills Ltd", vehicleNo: "HR-03-EF-9012", totalCostInr: 560000 },
    { feedItemId: maize.id, daysAgo: 10, qtyKg: 12000, partyName: "Agro Traders", vehicleNo: "HR-01-AB-1234", totalCostInr: 276000 },
    { feedItemId: soya.id, daysAgo: 5, qtyKg: 8000, partyName: "Protein Supplies", vehicleNo: "HR-02-CD-5678", totalCostInr: 384000 },
  ];

  for (const r of feedReceiptsData) {
    await prisma.feedReceipt.create({
      data: {
        feedItemId: r.feedItemId,
        date: midnightIST(r.daysAgo),
        partyName: r.partyName,
        vehicleNo: r.vehicleNo,
        qtyKg: r.qtyKg,
        totalCostInr: r.totalCostInr,
        enteredById: owner.id,
      },
    });
  }
  console.log("  ✓ Created feed receipts");

  // ============================================================
  // 6. PARTIES (buyers)
  // ============================================================
  const buyer1 = await prisma.party.create({
    data: {
      farmId: farm.id,
      name: "Delhi Egg Traders",
      type: "BUYER",
      phone: "9911223344",
      openingOutstandingInr: 0,
    },
  });

  const buyer2 = await prisma.party.create({
    data: {
      farmId: farm.id,
      name: "Mumbai Food Distributors",
      type: "BUYER",
      phone: "9922334455",
      openingOutstandingInr: 0,
    },
  });

  const buyer3 = await prisma.party.create({
    data: {
      farmId: farm.id,
      name: "Local Bakery Chain",
      type: "BUYER",
      phone: "9933445566",
      openingOutstandingInr: 0,
    },
  });
  console.log("  ✓ Created parties");

  // ============================================================
  // 7. DAILY REPORTS (60 days) + SCRIPTED MOMENTS
  // ============================================================
  // Base production parameters per shed
  const shedParams = {
    [shed1.id]: { flockId: flock1.id, baseRate: 0.92, baseMortality: 2, baseFeedKg: 950, baseWaterL: 1800 }, // Healthy, 28 wk
    [shed2.id]: { flockId: flock2.id, baseRate: 0.88, baseMortality: 3, baseFeedKg: 1200, baseWaterL: 2200 }, // 42 wk, will spike
    [shed3.id]: { flockId: flock3.id, baseRate: 0.82, baseMortality: 4, baseFeedKg: 700, baseWaterL: 1300 }, // Healthy, 55 wk
  };

  let openingBirds = {
    [shed1.id]: 7850,
    [shed2.id]: 9600,
    [shed3.id]: 5700,
  };

  for (let day = 59; day >= 0; day--) {
    const reportDate = midnightIST(day);

    for (const shed of [shed1, shed2, shed3]) {
      const params = shedParams[shed.id];
      let mortality = params.baseMortality;
      let feedUsedKg = params.baseFeedKg;
      let waterLitres = params.baseWaterL;
      let eggsCollected = 0;
      let eggsDamaged = 0;

      // SCRIPTED MOMENTS for Shed 2 (last 3 days: day 0, 1, 2)
      if (shed.id === shed2.id && day <= 2) {
        // Isolate the combined early warning before the independent 3x
        // mortality or 15% intake thresholds. Today's report remains a draft.
        mortality = [12, 9, 6][day];
        feedUsedKg = [950, 1030, 1060][day];
        waterLitres = [1750, 1900, 1950][day];
      }

      // Add small random variation for other days/sheds
      if (!(shed.id === shed2.id && day <= 2)) {
        mortality += seededInt(-1, 1);
        feedUsedKg += seededInt(-30, 30);
        waterLitres += seededInt(-50, 50);
      }

      mortality = Math.max(0, mortality);
      feedUsedKg = Math.max(100, feedUsedKg);
      waterLitres = Math.max(200, waterLitres);

      const layingRate = params.baseRate + (seededRandom() - 0.5) * 0.02;
      eggsCollected = Math.floor(openingBirds[shed.id] * layingRate);
      eggsDamaged = Math.floor(eggsCollected * 0.015); // ~1.5% damaged

      const closingBirds = openingBirds[shed.id] - mortality;

      // Determine status: DRAFT for today, SUBMITTED for past days
      const status = day === 0 ? "DRAFT" : "SUBMITTED";

      await prisma.dailyReport.create({
        data: {
          shedId: shed.id,
          flockId: params.flockId,
          date: reportDate,
          status,
          openingBirds: openingBirds[shed.id],
          mortality,
          closingBirds,
          eggsCollected,
          eggsDamaged,
          feedUsedKg: Math.round(feedUsedKg * 1000) / 1000,
          waterLitres: Math.round(waterLitres * 100) / 100,
          note: day === 0 ? "Today's entry (draft)" : undefined,
          enteredById: supervisor.id,
          submittedAt: day === 0 ? null : reportDate,
        },
      });

      if (status === "SUBMITTED") openingBirds[shed.id] = closingBirds;
    }
  }
  console.log("  ✓ Created 60 days of daily reports (with scripted Shed 2 spike)");

  // ============================================================
  // 8. SALES (last 30 days) — mix of LOCKED, PENDING, PAID, OUTSTANDING
  // ============================================================
  // One dispatch from 3 days ago still PENDING price lock (Shed 2 issue)
  const salesData = [
    // Day 27 - LOCKED, PAID
    { daysAgo: 27, party: buyer1, eggsStd: 12000, eggsJumbo: 800, eggsSmall: 400, eggsDmg: 200, rate: 5.20, priceStatus: "LOCKED", paid: true },
    // Day 24 - LOCKED, PAID
    { daysAgo: 24, party: buyer2, eggsStd: 15000, eggsJumbo: 1000, eggsSmall: 500, eggsDmg: 300, rate: 5.15, priceStatus: "LOCKED", paid: true },
    // Day 21 - LOCKED, PARTIAL PAYMENT (outstanding)
    { daysAgo: 21, party: buyer3, eggsStd: 10000, eggsJumbo: 600, eggsSmall: 300, eggsDmg: 150, rate: 5.25, priceStatus: "LOCKED", paid: false, partial: 45000 },
    // Day 18 - LOCKED, PAID
    { daysAgo: 18, party: buyer1, eggsStd: 13000, eggsJumbo: 900, eggsSmall: 450, eggsDmg: 250, rate: 5.18, priceStatus: "LOCKED", paid: true },
    // Day 15 - LOCKED, PAID
    { daysAgo: 15, party: buyer2, eggsStd: 14000, eggsJumbo: 950, eggsSmall: 420, eggsDmg: 220, rate: 5.22, priceStatus: "LOCKED", paid: true },
    // Day 12 - LOCKED, PARTIAL PAYMENT (outstanding)
    { daysAgo: 12, party: buyer1, eggsStd: 12500, eggsJumbo: 850, eggsSmall: 380, eggsDmg: 190, rate: 5.30, priceStatus: "LOCKED", paid: false, partial: 30000 },
    // Day 9 - LOCKED, PAID
    { daysAgo: 9, party: buyer3, eggsStd: 11000, eggsJumbo: 700, eggsSmall: 320, eggsDmg: 160, rate: 5.28, priceStatus: "LOCKED", paid: true },
    // Day 6 - LOCKED, UNPAID (outstanding)
    { daysAgo: 6, party: buyer2, eggsStd: 14500, eggsJumbo: 980, eggsSmall: 440, eggsDmg: 240, rate: 5.35, priceStatus: "LOCKED", paid: false },
    // Day 3 - PENDING price lock (scripted moment: stuck 3 days)
    { daysAgo: 3, party: buyer1, eggsStd: 13200, eggsJumbo: 900, eggsSmall: 410, eggsDmg: 210, rate: null, priceStatus: "PENDING", paid: false },
  ];

  for (const s of salesData) {
    const totalEggs = s.eggsStd + s.eggsJumbo + s.eggsSmall;
    const totalAmountInr =
      s.rate === null ? null : Math.round(totalEggs * s.rate * 100) / 100;
    const sale = await prisma.sale.create({
      data: {
        farmId: farm.id,
        date: midnightIST(s.daysAgo),
        partyId: s.party.id,
        eggsStandard: s.eggsStd,
        eggsJumbo: s.eggsJumbo,
        eggsSmall: s.eggsSmall,
        eggsDamaged: s.eggsDmg,
        totalEggs,
        priceStatus: s.priceStatus,
        ratePerEggInr: s.rate,
        totalAmountInr,
        enteredById: supervisor.id,
      },
    });

    const paidAmount = s.paid
      ? totalAmountInr
      : "partial" in s && s.partial
        ? s.partial
        : null;
    if (paidAmount) {
      await prisma.payment.create({
        data: {
          saleId: sale.id,
          partyId: s.party.id,
          date: midnightIST(Math.max(0, s.daysAgo - 2)),
          amountInr: paidAmount,
          mode: "BANK",
          note: s.paid ? "Paid in full" : "Partial payment",
        },
      });
    }
  }
  console.log("  ✓ Created sales and payments (incl. 3-day pending price lock)");

  // Keep flock currentBirds in step with the seeded daily reports.
  await prisma.flock.update({ where: { id: flock1.id }, data: { currentBirds: openingBirds[shed1.id] } });
  await prisma.flock.update({ where: { id: flock2.id }, data: { currentBirds: openingBirds[shed2.id] } });
  await prisma.flock.update({ where: { id: flock3.id }, data: { currentBirds: openingBirds[shed3.id] } });

  await refreshAlerts(prisma, today);
  console.log("  ✓ Active alerts:", (await prisma.alert.findMany()).map(a => a.type).join(", "));
}

if (require.main === module) {
  const prisma = new PrismaClient();
  prisma.$transaction(resetLocalDemo, { timeout: 60_000 })
    .then(() => {
      console.log("\n✅ Seed complete. Demo logins:");
      console.log("   OWNER      phone 9876543210  password owner123");
      console.log("   SUPERVISOR phone 9876543211  password super123");
    })
    .catch(error => { console.error(error); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
}

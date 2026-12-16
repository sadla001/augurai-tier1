import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { buildDisposableFarm } from "../scripts/disposable";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { formatDateIST, todayIST } from "../src/lib/dates";
import { feedStatus, shedSignals } from "../src/lib/digest";
import { dailyCsv } from "../src/lib/reports";

const today = todayIST();
const ago = (days: number) => new Date(+today - days * 86400000);

test("thresholds, optional water, short history and consecutive leakage", () => {
  const days = Array.from({ length: 9 }, (_, i) => ({
    date: ago(i), openingBirds: 1000, closingBirds: 998, mortality: 2,
    feedUsedKg: 100, waterLitres: 200 as number | null, eggsCollected: 900,
  }));
  const types = (rows = days) => shedSignals(rows).map(s => s.type);
  assert.deepEqual(types(), []);
  days[0].mortality = 3;
  days[0].waterLitres = 180;
  assert.deepEqual(types(days.slice(0, 3)), []);
  assert.deepEqual(types(), ["EARLY_WARNING"]);
  days[0].waterLitres = 170;
  assert.ok(types().includes("INTAKE_DROP"));
  days[0].waterLitres = null;
  assert.deepEqual(types(), []);
  days[0].eggsCollected = 850;
  assert.deepEqual(types(), ["PRODUCTION_DROP"]);
  days[0].mortality = 6;
  assert.ok(types().includes("MORTALITY_SPIKE"));
  days[0].openingBirds = 3000;
  assert.ok(types().includes("MORTALITY_SPIKE"));
  days[1].mortality = 3;
  assert.ok(types().includes("POSSIBLE_LEAKAGE"));
  assert.ok(!types([days[0], ...days.slice(2)]).includes("POSSIBLE_LEAKAGE"));
  assert.deepEqual([0, 699, 700, 1399, 1400].map(kg => feedStatus(kg, 100).status),
    ["CRITICAL", "CRITICAL", "WARNING", "WARNING", "OK"]);
  assert.equal(feedStatus(0, 0).daysRemaining, null);
  const csv = dailyCsv([{ ...days[0], shed: { name: "=1" }, flock: { batchCode: "Batch" },
    eggsDamaged: 0, status: "LOCKED", note: 'Comma, "quote"\nline' }]);
  assert.ok(csv.includes(`"'=1"`) && csv.includes('"Comma, ""quote""\nline"'));
});

test("Tier 1 production acceptance checks on a disposable farm", { timeout: 180000 }, async t => {
  const { cwd, env, cleanup } = buildDisposableFarm();
  const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  const server = spawn("next", ["start", "-H", "127.0.0.1", "-p", "0"], { cwd, env, stdio: ["ignore", "pipe", "inherit"] });
  t.after(async () => {
    server.kill();
    await db.$disconnect();
    cleanup();
  });
  const seeded = await db.alert.findMany({ include: { shed: true }, orderBy: { type: "asc" } });
  assert.deepEqual(seeded.map(a => [a.type, a.severity, a.shed?.name]), [
    ["EARLY_WARNING", "CRITICAL", "Shed B"], ["FEED_LOW", "CRITICAL", undefined],
    ["PRICE_LOCK_PENDING", "INFO", undefined],
  ]);
  assert.match(seeded[1].message, /Maize \(6/);
  assert.match(seeded[2].message, /3 days/);
  let base = "";
  for await (const line of createInterface({ input: server.stdout })) {
    if (line.includes("Local:")) base = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0] ?? "";
    if (line.includes("Ready")) break;
  }
  assert.ok(base, "production server must be ready");
  async function request(path: string, cookie = "", body?: object, status = 200) {
    const res = await fetch(base + path, {
      headers: { cookie, "Content-Type": "application/json" }, redirect: "manual",
      method: body ? "POST" : "GET", body: body && JSON.stringify(body),
    });
    assert.equal(res.status, status, `${path} returned ${res.status}`);
    return res;
  }
  async function login(phone: string, password: string) {
    const res = await request("/api/auth/login", "", { phone, password });
    return res.headers.get("set-cookie")!.split(";")[0];
  }
  const manifest = await (await request("/manifest.json")).json();
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === "maskable"));
  for (const { src, sizes } of [...manifest.icons, { src: "/apple-touch-icon.png", sizes: "180x180" }]) {
    const png = Buffer.from(await (await request(src)).arrayBuffer());
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes);
  }
  assert.match((await request("/sw.js")).headers.get("content-type") || "", /javascript/);
  const offline = await (await request("/offline")).text();
  assert.doesNotMatch(offline, /Green Valley|owner123|super123|₹/);
  const owner = await login("9876543210", "owner123");
  const supervisor = await login("9876543211", "super123");
  const alerts = "/api/owner/alerts";
  const reports = "/api/owner/reports";
  const range = `?from=${formatDateIST(ago(59))}&to=${formatDateIST(today)}`;
  assert.equal((await request("/", "", undefined, 307)).headers.get("location"), "/login");
  assert.equal((await request("/", owner, undefined, 307)).headers.get("location"), "/owner/dashboard");
  assert.equal((await request("/", supervisor, undefined, 307)).headers.get("location"), "/supervisor/dashboard");
  for (const path of [alerts, reports, reports + "?csv=sales", reports + "?csv=daily",
    "/api/owner/digest", "/api/owner/feed", "/api/owner/sales", "/api/owner/setup", `/api/owner/shed/${seeded[0].shedId}`,
    "/owner/reports", "/owner/alerts", "/owner/dashboard", "/owner/sheds", "/owner/feed", "/owner/sales", "/owner/setup",
    `/owner/shed/${seeded[0].shedId}`]) {
    await request(path, supervisor, undefined, 403);
    await request(path, owner);
  }
  for (const path of [alerts, "/api/owner/feed", "/api/owner/sales", "/api/owner/setup"]) {
    await request(path, supervisor, {}, 403);
  }
  await request(reports, "", undefined, 401);
  await request(reports + "?from=2026-02-30", owner, undefined, 400);
  const json = async (path: string) => (await request(path, owner)).json();
  const digest = await json("/api/owner/digest");
  // Manually checked yesterday: 19,831 eggs / 22,617 closing; 15 / 22,632 opening.
  assert.deepEqual(digest.totals, {
    eggs: 19831, productionPct: 87.68, mortality: 15, mortalityPct: 0.07,
    feedUsedKg: 2647, feedPerBirdG: 117.036, lockedRevenueInr: 0,
  });
  assert.equal(digest.totalOutstandingInr, 140166);
  assert.deepEqual(digest.sheds.map((s: { status: string }) => s.status), ["OPTIMAL", "CRITICAL", "OPTIMAL"]);
  const b = digest.sheds[1];
  if (process.env.TEST_UI === "1") {
    execFileSync(process.execPath, ["tests/browser.cjs", base, formatDateIST(today), b.id, "preview"], { stdio: "inherit" });
  }
  assert.equal(b.closingBirds, 9417);
  assert.equal(b.productionPct, 87.36);
  assert.equal(b.mortalityPct, 0.1);
  assert.equal(b.feedPerBirdG, 109.377);
  // Previous seven counts sum to 22. Average daily feed/bird = 125.499 g.
  assert.equal(b.variance.mortality, 186.36);
  assert.equal(b.variance.feedPerBirdG, -12.85);
  assert.equal(b.variance.waterLitres, -11.7);
  assert.equal(digest.feed.find((i: { name: string }) => i.name === "Maize").daysRemaining, 6.4);
  assert.equal(digest.exceptions.length, 3);
  const emptyRange = `?from=${formatDateIST(ago(65))}&to=${formatDateIST(ago(60))}`;
  const empty = await json(reports + emptyRange);
  assert.deepEqual(empty.periods, []);
  assert.equal(empty.totals.productionPct, null);
  assert.match(await (await request("/owner/reports" + emptyRange, owner)).text(), /No submitted reports or sales/);
  const daily = await json(reports + range);
  const weekly = await json(reports + range + "&view=weekly");
  assert.equal(daily.periods.length, 59);
  assert.deepEqual(weekly.totals, daily.totals);
  assert.equal(weekly.periods.reduce((sum: number, p: { entries: number }) => sum + p.entries, 0), 177);
  assert.equal(daily.totals.pending, 1);
  // These seed rows have no embedded commas or newlines.
  const exportRows = async (kind: string) => (await (await request(`${reports}${range}&csv=${kind}`, owner)).text())
    .trim().split("\r\n").slice(1).map(line => line.split(","));
  const rows = await exportRows("daily");
  const sales = await exportRows("sales");
  assert.equal(rows.length, 177);
  assert.equal(sales.length, 9);
  assert.equal(rows.reduce((sum, r) => sum + Number(r[7]), 0), daily.totals.eggsCollected);
  assert.equal(rows.reduce((sum, r) => sum + Number(r[5]), 0), daily.totals.mortality);
  assert.equal(rows.reduce((sum, r) => sum + Number(r[9]), 0), daily.totals.feedUsedKg);
  assert.equal(sales.reduce((sum, r) => sum + Number(r[7]), 0), daily.totals.billableEggs);
  assert.equal(sales.reduce((sum, r) => sum + Math.round(Number(r[10]) * 100), 0), Math.round(daily.totals.lockedRevenueInr * 100));
  assert.equal(sales.at(-1)![10], "");
  assert.equal((await json("/api/owner/digest")).exceptions.length, 3);
  assert.equal((await json(alerts)).active.length, 3);
  assert.equal(await db.alert.count(), 3);
  const ack = { id: seeded[0].id, note: "Called vet" };
  await request(alerts, owner, ack);
  await request(alerts, owner, ack, 409);
  const result = await json(alerts);
  assert.equal(result.active.length, 2);
  assert.equal(result.history[0].ackNote, ack.note);
  assert.equal(await db.auditLog.count({ where: { action: "ALERT_ACK" } }), 1);
  const maize = await db.feedItem.findFirstOrThrow({ where: { name: "Maize" } });
  const receipt = { action: "receipt", feedItemId: maize.id, date: formatDateIST(today), partyName: "Test", qtyKg: 10000 };
  const amber = await (await request("/api/owner/feed", owner, receipt)).json();
  assert.equal(amber.item.status, "WARNING");
  assert.equal(amber.item.currentStockKg, 28000);
  assert.equal((await db.alert.findUniqueOrThrow({ where: { id: seeded[1].id } })).severity, "WARNING");
  const green = await (await request("/api/owner/feed", owner, { ...receipt, qtyKg: 20000 })).json();
  assert.equal(green.item.status, "OK");
  assert.equal(green.item.daysRemaining, 17.1);
  assert.equal(await db.alert.count({ where: { type: "FEED_LOW", status: "ACTIVE" } }), 0);
  const pending = await db.sale.findFirstOrThrow({ where: { priceStatus: "PENDING" } });
  const saleAction = async (body: object) => (await request("/api/owner/sales", owner, body)).json();
  const lock = { action: "lock", saleId: pending.id, ratePerEggInr: 5.5 };
  const priced = await saleAction(lock);
  assert.equal(priced.sale.totalAmountInr, 79805);
  assert.equal(priced.totalOutstandingInr, 219971);
  assert.equal(priced.pendingCount, 0);
  assert.equal(priced.sales.length, 9);
  await request("/api/owner/sales", owner, lock, 409);
  const paid = await saleAction({ action: "payment", partyId: pending.partyId, saleId: pending.id,
    amountInr: 10000, date: formatDateIST(today), mode: "BANK" });
  assert.equal(paid.totalOutstandingInr, 209971);
  assert.equal(paid.sales.find((s: { id: string }) => s.id === pending.id).paidInr, 10000);
  const second = await saleAction({ action: "dispatch", date: formatDateIST(today), partyId: pending.partyId,
    eggsStandard: 90, eggsJumbo: 8, eggsSmall: 2, eggsDamaged: 3 });
  assert.equal(second.totalOutstandingInr, 209971);
  assert.equal(second.sale.totalEggs, 100);
  const lump = await saleAction({ action: "lock", saleId: second.sale.id, totalAmountInr: 532.15 });
  assert.equal(lump.sale.ratePerEggInr, 5.3215);
  assert.equal(lump.totalOutstandingInr, 210503.15);
  assert.equal((await json("/api/owner/digest")).totalOutstandingInr, 210503.15);
  assert.equal(await db.alert.count({ where: { status: "ACTIVE" } }), 0);
  const draft = { shedId: seeded[0].shedId, date: formatDateIST(today), mortality: 60,
    eggsCollected: 8000, eggsDamaged: 5, feedUsedKg: 900, submit: false };
  const entry = "/api/supervisor/entry";
  const invalidMortality = await request(entry, supervisor, { ...draft, mortality: 9418, submit: true }, 400);
  assert.match((await invalidMortality.json()).error, /Mortality cannot exceed opening birds/);
  const invalidEggs = await request(entry, supervisor, { ...draft, eggsCollected: 18715, submit: true }, 400);
  assert.match((await invalidEggs.json()).error, /Eggs collected cannot exceed/);
  await request(entry, supervisor, draft);
  assert.equal(await db.alert.count(), 3);
  await request(entry, supervisor, { ...draft, submit: true });
  await request(entry, supervisor, { ...draft, submit: true }, 409);
  await request(entry, supervisor, draft, 409);
  assert.equal(await db.alert.count({ where: { type: "MORTALITY_SPIKE", status: "ACTIVE" } }), 1);
  assert.equal((await db.feedItem.findUniqueOrThrow({ where: { id: maize.id } })).currentStockKg, 47100);
  await request("/api/owner/feed", owner, { action: "adjust", feedItemId: maize.id, currentStockKg: 100 });
  const shedA = await db.shed.findFirstOrThrow({ where: { name: "Shed A" } });
  await request(entry, supervisor, { ...draft, shedId: shedA.id, mortality: 2, eggsCollected: 7100, submit: true });
  assert.equal((await db.feedItem.findUniqueOrThrow({ where: { id: maize.id } })).currentStockKg, -800);
  assert.equal(await db.alert.count({ where: { type: "STOCK_DEFICIT", status: "ACTIVE" } }), 1);
  const feed = await json("/api/owner/feed");
  assert.equal(feed.items.find((item: { id: string }) => item.id === maize.id).currentStockKg, 0);
  await request("/api/owner/feed", owner, receipt);
  assert.equal(await db.alert.count({ where: { type: "STOCK_DEFICIT", status: "ACTIVE" } }), 0);

  // Remove only the disposable fixture's farm records. Keep the two login accounts.
  await db.payment.deleteMany();
  await db.sale.deleteMany();
  await db.dailyReport.deleteMany();
  await db.farm.deleteMany();
  const setup = async (action: string, fields: object) =>
    (await request("/api/owner/setup", owner, { action, ...fields })).json();
  const initial = await json("/api/owner/digest");
  assert.equal(initial.sheds.length, 0);
  assert.equal(initial.totals.productionPct, null);
  assert.deepEqual((await json("/api/owner/sales")).sales, []);
  await setup("updateFarm", { name: "New farm", location: "Karnal" });
  const created = await setup("createShed", { name: "First shed", capacityBirds: 1000 });
  const shedId = created.sheds[0].id;
  await setup("setFlockOpening", { shedId, batchCode: "L01", initialBirds: 1000, currentBirds: 980, ageWeeks: 30 });
  await setup("createFeedItem", { name: "Layer Mash", currentStockKg: 2000, reorderThresholdDays: 7 });
  await setup("createParty", { name: "First buyer", type: "BUYER", openingOutstandingInr: 700 });
  const before = await json("/api/owner/digest");
  assert.equal(before.feed[0].daysRemaining, null);
  assert.equal(before.totalOutstandingInr, 700);
  const first = await (await request(entry, supervisor, { ...draft, shedId, date: formatDateIST(ago(1)),
    mortality: 1, eggsCollected: 880, feedUsedKg: 100, submit: true })).json();
  assert.equal(first.openingBirds, 980);
  const after = await json("/api/owner/digest");
  assert.equal(after.sheds[0].closingBirds, 979);
  assert.equal(after.sheds[0].variance.feedPerBirdG, null);
  assert.equal(after.feed[0].daysRemaining, 19);
  assert.equal(after.totals.productionPct, 89.89);
  assert.deepEqual(after.exceptions, []);

  if (process.env.TEST_UI === "1") {
    const buyer = await db.party.findFirstOrThrow();
    await saleAction({ action: "dispatch", date: formatDateIST(ago(3)), partyId: buyer.id,
      eggsStandard: 13200, eggsJumbo: 900, eggsSmall: 410, eggsDamaged: 210 });
    execFileSync(process.execPath, ["tests/browser.cjs", base, formatDateIST(today), shedId], { stdio: "inherit" });
    const synced = await db.dailyReport.findUniqueOrThrow({ where: { shedId_date: { shedId, date: today } } });
    assert.equal(synced.status, "SUBMITTED");
    assert.equal(synced.note, "Offline check");
    assert.equal((await json("/api/owner/digest")).totalOutstandingInr, 80505);
  }
});

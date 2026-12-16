// Optional mobile-width Chromium pass, invoked only by the disposable production test.
const assert = require("node:assert/strict");
const puppeteer = require("puppeteer");
const [, , base, date, shedId] = process.argv;

async function run() {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  const browser = await puppeteer.launch({ headless: true });
  const errors = [];
  try {
    async function signIn(phone, password, role) {
      const context = await browser.createBrowserContext();
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.on("pageerror", error => errors.push(error.message));
      await page.setViewport({ width: 390, height: 844 });
      await page.goto(base, { waitUntil: "networkidle2" });
      assert.equal(new URL(page.url()).pathname, "/login");
      await page.type("#phone", phone);
      await page.type("#password", password);
      await page.click('button[type="submit"]');
      await page.waitForFunction(expected => location.pathname === expected, {}, `/${role}/dashboard`);
      return page;
    }
    const page = await signIn("9876543211", "super123", "supervisor");
    const entry = `${base}/supervisor/entry/${shedId}?date=${date}`;
    await page.goto(entry);
    await page.waitForSelector("#mortality");
    await page.setOfflineMode(true);
    await page.type("#mortality", "1");
    await page.type("#eggsCollected", "880");
    await page.type("#feedUsedKg", "105");
    await page.type("#note", "Offline check");
    await page.click('button[type="button"]');
    await page.waitForSelector("::-p-text(pending sync)");
    await page.setOfflineMode(false);
    await page.waitForSelector("::-p-text(Draft synced)");
    await page.reload();
    await page.waitForSelector("#note");
    assert.equal(await page.$eval("#note", el => el.value), "Offline check");
    await page.click('button[type="submit"]');
    await page.waitForSelector("::-p-text(Already submitted)");
    await page.reload();
    await page.waitForSelector("::-p-text(Already submitted)");
    assert.equal(await page.$("#mortality"), null);
    assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /₹|outstanding|revenue/i);

    const owner = await signIn("9876543210", "owner123", "owner");
    await owner.waitForSelector("::-p-text(First shed)");
    assert.doesNotMatch(await owner.evaluate(() => document.body.innerText), /NaN|Infinity/);
    await owner.click('a[href="/owner/sales"]');
    await owner.waitForSelector("::-p-text(Set Price)");
    await owner.click("::-p-text(Set Price)");
    await owner.type('[name="rate"]', "5.50");
    await owner.waitForFunction(() => document.querySelector('[name="total"]').value === "79805.00");
    await owner.locator('[name="total"]').fill("72550");
    await owner.waitForFunction(() => document.querySelector('[name="rate"]').value === "5");
    await owner.click('[name="rate"]', { clickCount: 3 });
    await owner.keyboard.type("5.50");
    assert.equal(await owner.$eval('[name="total"]', input => input.value), "79805.00");
    const [lock] = await Promise.all([
      owner.waitForResponse(res => res.url().endsWith("/api/owner/sales") && res.request().method() === "POST"),
      owner.click('form button[type="submit"]'),
    ]);
    assert.equal((await lock.json()).totalOutstandingInr, 80505);
    await owner.waitForSelector("::-p-text(Saved)");
    assert.match(await owner.evaluate(() => document.body.innerText), /80,505\.00/);
    assert.equal(await owner.$('[name="rate"]'), null);
    assert.deepEqual(errors, []);
    console.log("Chromium passed: offline save, reconnect, reload, locked entry, two-way price preview and post-lock totals.");
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });

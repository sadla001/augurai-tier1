// Optional mobile-width Chromium pass, invoked only by the disposable production test.
const assert = require("node:assert/strict");
const puppeteer = require("puppeteer");
const [, , base, date, shedId] = process.argv;

async function run() {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  const browser = await puppeteer.launch({ headless: true });
  const errors = [];
  try {
    const workerSessions = new Map();
    async function setOffline(page, offline) {
      // Chromium gives a service worker its own network target. Changing the
      // tab alone can leave the worker able to follow live server redirects.
      const target = await browser.waitForTarget(t => t.type() === "service_worker" &&
        t.browserContext() === page.browserContext() && t.url().startsWith(`${base}/sw.js`));
      if (!workerSessions.has(target)) {
        const session = await target.createCDPSession();
        await session.send("Network.enable");
        workerSessions.set(target, session);
      }
      const client = workerSessions.get(target);
      await client.send("Network.emulateNetworkConditions", {
        offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
      });
      await page.setOfflineMode(offline);
    }
    async function checkLayout(page, name) {
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.equal(overflow, 0, `${name} has ${overflow}px of horizontal overflow`);
      if (process.env.PREVIEW_DIR) {
        await page.screenshot({ path: `${process.env.PREVIEW_DIR}/augurai-${name}.png` });
      }
    }
    async function signIn(phone, password, role) {
      // Chrome disallows app installation in incognito. Use the temporary
      // regular profile for the supervisor and isolate the owner's cookies.
      const context = role === "supervisor" ? browser.defaultBrowserContext() : await browser.createBrowserContext();
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.on("pageerror", error => errors.push(error.message));
      await page.setViewport({ width: 390, height: 844 });
      await page.goto(base, { waitUntil: "networkidle2" });
      assert.equal(new URL(page.url()).pathname, "/login");
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      assert.equal(await page.$eval('link[rel="manifest"]', el => el.href), `${base}/manifest.json`);
      if (role === "supervisor") {
        const client = await page.createCDPSession();
        const { installabilityErrors } = await client.send("Page.getInstallabilityErrors");
        assert.deepEqual(installabilityErrors, []);
        await client.detach();
      }
      if (process.argv[5] === "preview") {
        await checkLayout(page, "login");
        await page.click(role === "owner" ? ".demo-role:first-child" : ".demo-role:last-child");
        assert.equal(await page.$eval("#phone", el => el.value), phone);
      } else {
        await page.type("#phone", phone);
        await page.type("#password", password);
      }
      await page.click('button[type="submit"]');
      await page.waitForFunction(expected => location.pathname === expected, {}, `/${role}/dashboard`);
      return page;
    }
    if (process.argv[5] === "preview") {
      const dashboard = await signIn("9876543210", "owner123", "owner");
      await dashboard.waitForSelector(".shed-card");
      await checkLayout(dashboard, "digest");
      await dashboard.setViewport({ width: 1440, height: 1080 });
      await checkLayout(dashboard, "desktop");
      await dashboard.setViewport({ width: 360, height: 800 });
      await dashboard.click(".phone-nav button");
      await dashboard.click('dialog a[href="/owner/alerts"]');
      await dashboard.waitForSelector("article");
      await checkLayout(dashboard, "alerts");
      for (const [path, selector] of [
        ["sheds", ".shed-card"], [`shed/${shedId}`, "input[type=range]"], ["feed", "details"],
        ["sales", "fieldset"], ["reports", "main section"], ["setup", "#Sheds"],
      ]) {
        await dashboard.goto(`${base}/owner/${path}`);
        await dashboard.waitForSelector(selector);
        await checkLayout(dashboard, path.split("/")[0]);
        if (path.startsWith("shed/")) {
          await dashboard.click(".segments button:last-child");
          await dashboard.waitForSelector('input[type=range][max="29"]');
          await dashboard.focus("input[type=range]");
          await dashboard.keyboard.press("Home");
          await dashboard.waitForFunction(() => document.querySelector("input[type=range]").value === "0");
        }
      }
      const supervisor = await signIn("9876543211", "super123", "supervisor");
      await supervisor.waitForSelector(".shed-card");
      await checkLayout(supervisor, "supervisor");
      await supervisor.click('button[aria-label="Next day"]');
      const draftLink = `a[href="/supervisor/entry/${shedId}?date=${date}"]`;
      await supervisor.waitForSelector(draftLink, { visible: true });
      assert.match(await supervisor.$eval(draftLink, el => el.innerText), /Draft saved/);
      await supervisor.click(draftLink);
      await supervisor.waitForSelector("#mortality");
      await checkLayout(supervisor, "entry");
      assert.deepEqual(errors, []);
      console.log("Responsive route checks passed.");
      return;
    }
    const page = await signIn("9876543211", "super123", "supervisor");
    const entry = `${base}/supervisor/entry/${shedId}?date=${date}`;
    await page.goto(entry);
    await page.waitForSelector("#mortality");
    await setOffline(page, true);
    await page.type("#mortality", "1");
    await page.type("#eggsCollected", "880");
    await page.type("#feedUsedKg", "105");
    await page.type("#note", "Offline check");
    await page.click('button[type="button"]');
    await page.waitForSelector("::-p-text(pending sync)");
    const relaunch = await page.goto(base);
    assert.equal(relaunch.fromServiceWorker(), true);
    assert.equal(new URL(page.url()).pathname, "/");
    await page.waitForSelector("::-p-text(Pending sync)").catch(async err => {
      console.error("Offline launch:", await page.evaluate(() => document.body.innerText), errors);
      throw err;
    });
    await checkLayout(page, "offline-sheds");
    await page.click(".shed-card");
    await page.waitForSelector("#note");
    assert.equal(await page.$eval("#note", el => el.value), "Offline check");
    assert.equal(await page.$eval('button[type="submit"]', el => el.disabled), true);
    await page.reload();
    await page.waitForSelector("::-p-text(pending sync)");
    await checkLayout(page, "offline-entry");
    await setOffline(page, false);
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
    await setOffline(page, true);
    await page.reload();
    await page.waitForSelector("::-p-text(Already submitted)");
    await setOffline(page, false);
    await page.waitForSelector('button[aria-label="Sign out"]:enabled');
    await Promise.all([page.waitForNavigation(), page.click('button[aria-label="Sign out"]')]);
    await setOffline(page, true);
    await page.goto(base);
    await page.waitForSelector("::-p-text(You’re offline)");
    assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /First shed|Offline check/);

    const owner = await signIn("9876543210", "owner123", "owner");
    await owner.waitForSelector("::-p-text(First shed)");
    assert.doesNotMatch(await owner.evaluate(() => document.body.innerText), /NaN|Infinity/);
    await owner.click('.phone-nav a[href="/owner/sales"]');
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
    await setOffline(owner, true);
    await owner.reload();
    await owner.waitForSelector("::-p-text(You’re offline)");
    assert.doesNotMatch(await owner.evaluate(() => document.body.innerText), /₹|80,505|First buyer/);
    const cached = await owner.evaluate(async () => {
      const urls = [];
      for (const name of await caches.keys()) {
        for (const req of await (await caches.open(name)).keys()) urls.push(new URL(req.url).pathname);
      }
      return urls;
    });
    assert.ok(cached.includes("/offline"));
    assert.ok(!cached.some(url => /^\/(api|owner|supervisor|login)\b/.test(url)));
    assert.deepEqual(errors, []);
    console.log("Chromium passed: PWA installability, offline relaunch, reconnect, locked entry, sign-out, owner fallback, two-way pricing and post-lock totals.");
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });

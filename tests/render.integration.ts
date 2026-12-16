import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { buildDisposableFarm } from "../scripts/disposable";

test("hosted demo: migrate, initialize once, restart, recover a backup", { timeout: 180_000 }, async t => {
  const { cwd, env, cleanup } = buildDisposableFarm("render");
  t.after(cleanup);
  const owner = randomBytes(18).toString("hex");
  const supervisor = randomBytes(18).toString("hex");
  const prepare = () => execFileSync("tsx", ["scripts/prepare-render.ts"], {
    cwd, env, encoding: "utf8", stdio: "pipe",
  });
  assert.throws(prepare, /AUGURAI_INITIAL_OWNER_PASSWORD/);
  env.AUGURAI_INITIAL_OWNER_PASSWORD = owner;
  env.AUGURAI_INITIAL_SUPERVISOR_PASSWORD = supervisor;
  const log = prepare();
  assert.ok(!log.includes(owner) && !log.includes(supervisor));
  assert.throws(() => execFileSync("tsx", ["prisma/seed.ts"], { cwd, env, stdio: "pipe" }), /reset is disabled/);

  const chunks = join(cwd, ".next/static/chunks");
  for (const path of readdirSync(chunks, { recursive: true, encoding: "utf8" })) {
    if (path.endsWith(".js")) {
      assert.doesNotMatch(readFileSync(join(chunks, path), "utf8"), /owner123|super123/);
    }
  }

  async function withServer(check: (base: string) => Promise<void>) {
    const server = spawn("next", ["start", "-H", "127.0.0.1", "-p", "0"], {
      cwd, env, stdio: ["ignore", "pipe", "inherit"],
    });
    try {
      let base = "";
      for await (const line of createInterface({ input: server.stdout })) {
        if (line.includes("Local:")) base = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0] || "";
        if (line.includes("Ready")) break;
      }
      assert.ok(base);
      assert.deepEqual(await (await fetch(`${base}/api/health`)).json(), { ok: true });
      await check(base);
    } finally {
      if (server.exitCode === null) {
        const stopped = once(server, "exit");
        server.kill();
        await stopped;
      }
    }
  }

  async function login(base: string, phone: string, password: string, status = 200) {
    const res = await fetch(`${base}/api/auth/login`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, password }),
    });
    assert.equal(res.status, status);
    return res.headers.get("set-cookie")?.split(";")[0] || "";
  }
  await withServer(async base => {
    assert.doesNotMatch(await (await fetch(`${base}/login`)).text(), /Try a demo account/);
    const redirect = await fetch(`${base}/owner/dashboard`, { redirect: "manual" });
    assert.equal(new URL(redirect.headers.get("location")!).origin, env.RENDER_EXTERNAL_URL);
    await login(base, "9876543210", "owner123", 401);
    const staff = await login(base, "9876543211", supervisor);
    assert.equal((await fetch(`${base}/owner/sales`, { headers: { cookie: staff } })).status, 403);
    const cookie = await login(base, "9876543210", owner);
    const saved = await fetch(`${base}/api/owner/setup`, {
      method: "POST", headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "updateFarm", name: "Restart check", location: "Karnal" }),
    });
    assert.equal(saved.status, 200);
    execFileSync("tsx", ["scripts/backup.ts"], { cwd, env });
  });

  delete env.AUGURAI_INITIAL_OWNER_PASSWORD;
  delete env.AUGURAI_INITIAL_SUPERVISOR_PASSWORD;
  assert.match(prepare(), /Existing owner found/);
  await withServer(async base => {
    const cookie = await login(base, "9876543210", owner);
    const setup = await (await fetch(`${base}/api/owner/setup`, { headers: { cookie } })).json();
    assert.equal(setup.farm.name, "Restart check");
    assert.equal(setup.users.length, 2);
  });
  const dir = join(cwd, "backups");
  assert.equal(readdirSync(dir).filter(name => name.startsWith("daily-")).length, 1);
  for (const name of ["manual.db", "before-deploy.db"]) {
    const backup = new PrismaClient({ datasourceUrl: `file:${join(dir, name)}` });
    try {
      assert.equal((await backup.farm.findFirstOrThrow()).name, "Restart check");
      assert.equal(await backup.dailyReport.count(), 180);
      assert.deepEqual(await backup.$queryRaw`PRAGMA integrity_check`, [{ integrity_check: "ok" }]);
    } finally {
      await backup.$disconnect();
    }
  }
});

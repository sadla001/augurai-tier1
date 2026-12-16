import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// The seed deletes existing records. Never copy .env, dev.db or the dev server's
// .next directory into the disposable app, and override any inherited database.
export function buildDisposableFarm() {
  const cwd = mkdtempSync(join(tmpdir(), "augurai-demo-"));
  const cleanup = () => rmSync(cwd, { recursive: true, force: true });
  const env = {
    ...process.env, DATABASE_URL: `file:${cwd}/demo.db`, NEXT_TELEMETRY_DISABLED: "1",
    SESSION_SECRET: randomBytes(32).toString("hex"),
  };
  try {
    for (const file of ["src", "public", "prisma/schema.prisma", "prisma/seed.ts", "package.json",
      "tsconfig.json", "tailwind.config.ts", "postcss.config.js", "next.config.js"]) {
      cpSync(file, join(cwd, file), { recursive: true });
    }
    symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
    const run = (cmd: string, args: string[]) => execFileSync(cmd, args, { cwd, env, stdio: "inherit" });
    run("prisma", ["db", "push", "--skip-generate"]);
    run("tsx", ["prisma/seed.ts"]);
    run("next", ["build"]);
    return { cwd, env, cleanup };
  } catch (error) {
    cleanup();
    throw error;
  }
}

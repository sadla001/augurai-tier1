import { PrismaClient } from "@prisma/client";
import { access, mkdir, readdir, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export function databaseFile() {
  const url = process.env.DATABASE_URL;
  if (!url?.startsWith("file:/") || (process.env.RENDER && url !== "file:/var/data/augurai.db")) {
    throw new Error("Use the absolute SQLite URL on the mounted data disk.");
  }
  return fileURLToPath(url);
}

// A live SQLite file (and its journal) must not be copied with a plain cp.
// VACUUM INTO writes a consistent standalone database, even while Next runs.
export async function backupDatabase(kind: "daily" | "before-deploy" | "manual") {
  const file = databaseFile();
  await access(file);
  const dir = join(dirname(file), "backups");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const date = new Date().toISOString().slice(0, 10);
  const name = kind === "daily" ? `daily-${date}.db` : `${kind}.db`;
  const files = await readdir(dir);
  if (kind === "daily" && files.includes(name)) return;
  const target = join(dir, name);
  const tmp = `${target}.${process.pid}.tmp`;
  const db = new PrismaClient();
  try {
    await rm(tmp, { force: true });
    await db.$executeRaw`VACUUM INTO ${tmp}`;
    await rename(tmp, target);
    console.log(`SQLite backup ready: ${target}`);
    if (kind === "daily") {
      const previous = files.filter(f => /^daily-\d{4}-\d\d-\d\d\.db$/.test(f)).sort();
      for (const old of previous.slice(0, -6)) await rm(join(dir, old));
    }
  } finally {
    await db.$disconnect();
    await rm(tmp, { force: true });
  }
}

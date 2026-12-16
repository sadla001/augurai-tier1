import { execFileSync } from "node:child_process";
import { access, stat } from "node:fs/promises";
import { constants } from "node:fs";
import { dirname } from "node:path";
import { PrismaClient } from "@prisma/client";
import { populateDemo } from "../prisma/seed";
import { backupDatabase, databaseFile } from "../src/lib/backup";
import { checkSessionSecret } from "../src/lib/session";

function initialPassword(role: "OWNER" | "SUPERVISOR") {
  const key = `AUGURAI_INITIAL_${role}_PASSWORD`;
  const password = process.env[key];
  if (!password || password.trim().length < 16 || Buffer.byteLength(password) > 72) {
    throw new Error(`Set ${key} to a private password (16+ characters, at most 72 bytes).`);
  }
  return password;
}

async function prepare() {
  checkSessionSecret();
  if (process.env.NEXT_PUBLIC_LOCAL_DEMO === "1") throw new Error("Disable local demo controls on Render.");
  const file = databaseFile();
  // Do not create a missing mount directory on the ephemeral filesystem.
  await access(dirname(file), constants.W_OK);
  const existing = await stat(file).catch(error => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  if (existing?.size) await backupDatabase("before-deploy");
  execFileSync("prisma", ["migrate", "deploy"], { stdio: "inherit" });

  const db = new PrismaClient();
  try {
    await db.$transaction(async tx => {
      const owner = await tx.user.findFirst({ where: { role: "OWNER", active: true } });
      if (owner) {
        console.log("Existing owner found. Keeping credentials and farm records.");
        return;
      }
      if (await tx.user.count() || await tx.farm.count()) {
        throw new Error("Existing database has no active owner. Restore access before restarting.");
      }
      const first = initialPassword("OWNER");
      const second = initialPassword("SUPERVISOR");
      if (first === second) throw new Error("Use different passwords for the two roles.");
      await populateDemo(tx, first, second);
    }, { timeout: 60_000 });
  } finally {
    await db.$disconnect();
  }
  await backupDatabase("daily");
}

prepare().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

import { backupDatabase } from "../src/lib/backup";

backupDatabase("manual").catch(error => {
  console.error(error);
  process.exitCode = 1;
});

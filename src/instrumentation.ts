export async function register() {
  // Keep the SQLite and filesystem imports out of the Edge bundle.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.RENDER !== "true") return;
    const { backupDatabase } = await import("./lib/backup");
    // Startup took today's backup; check hourly for a new UTC date or a failed run.
    setInterval(() => {
      backupDatabase("daily").catch(error => console.error("Daily SQLite backup failed", error));
    }, 60 * 60 * 1000).unref();
  }
}

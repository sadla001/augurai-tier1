import { spawn } from "node:child_process";
import { buildDisposableFarm } from "./disposable";

const { cwd, env, cleanup } = buildDisposableFarm();
console.log("Disposable AUGURAI demo. Press Ctrl+C to stop and discard demo changes.");
const server = spawn("next", ["start", "-H", "127.0.0.1", "-p", process.env.DEMO_PORT || "3001"], { cwd, env, stdio: "inherit" });
process.once("SIGINT", () => server.kill("SIGINT"));
process.once("SIGTERM", () => server.kill("SIGTERM"));
server.once("close", code => {
  cleanup();
  process.exitCode = code ?? 0;
});

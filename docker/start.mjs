// Supervisor: starts the API (+ background worker) and the web server in one container.
// ROLE=all (default) | web | api | worker  — the same image can later be split into separate processes
// (Fly process groups, Kubernetes deployments) with no code change.
import { spawn } from "node:child_process";

const role = process.env.ROLE ?? "all";
const apiPort = process.env.API_PORT ?? "4000";
const webPort = process.env.PORT ?? "3000";
const children = [];
let stopping = false;

function run(name, cmd, args, env) {
  const child = spawn(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } });
  children.push({ name, child });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    console.error(`[start] ${name} exited (${signal ?? code}); stopping the container so the platform restarts it`);
    shutdown(code ?? 1);
  });
}

function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const { child } of children) child.kill("SIGTERM");
  setTimeout(() => process.exit(code), 8000).unref();
  Promise.all(children.map(({ child }) => new Promise((r) => (child.exitCode !== null ? r() : child.once("exit", r))))).then(() => process.exit(code));
}
process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));

if (role === "all" || role === "api") {
  // In a single container the API sits behind the web server on localhost; as the only process it takes the public port.
  const port = role === "api" ? webPort : apiPort;
  run("api", "node", ["backend/dist/server.js"], { PORT: port, ROLE: role === "all" ? "all" : "api" });
}
if (role === "worker") run("worker", "node", ["backend/dist/worker.js"], {});
if (role === "all" || role === "web") run("web", "node", ["web/server.js"], { PORT: webPort, HOSTNAME: "0.0.0.0" });
console.log(`[start] role=${role} web=:${webPort} api=:${apiPort}`);

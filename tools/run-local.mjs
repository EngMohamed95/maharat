// Runs the latest API and web code locally without a production build.
// The API runs from TypeScript source (ts-node) and the web app uses a separate Next.js build folder,
// so stale or locked output in apps/api/dist or apps/web/.next never blocks a start.
// PostgreSQL: if nothing listens on 127.0.0.1:5432 yet, the embedded local runtime (tools/start-local-postgres.mjs)
// is started first; an already-running database (Docker or a separate db:local) is reused.
import { spawn } from "node:child_process";
import { connect } from "node:net";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const children = [];

function portOpen(port) {
  return new Promise((resolvePort) => {
    const socket = connect({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolvePort(true);
    });
    socket.once("error", () => resolvePort(false));
  });
}

async function waitForPort(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await portOpen(port)) return true;
    await new Promise((done) => setTimeout(done, 500));
  }
  return false;
}

function start(name, cwd, args, env) {
  const child = spawn(process.execPath, args, { cwd: resolve(root, cwd), env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  const prefix = `[${name}] `;
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => process.stdout.write(chunk.replace(/^(?=.)/gm, prefix)));
  }
  child.on("exit", (code) => {
    console.log(`${prefix}exited with code ${code}`);
    shutdown(code ?? 1);
  });
  children.push(child);
}

function shutdown(code) {
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exitCode = code;
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

if (await portOpen(5432)) {
  console.log("[db] Reusing the PostgreSQL server already listening on 127.0.0.1:5432.");
} else {
  start("db", ".", [resolve(root, "tools/start-local-postgres.mjs")], {});
  if (!(await waitForPort(5432, 60_000))) {
    console.error("[db] PostgreSQL did not start within 60 seconds.");
    shutdown(1);
    process.exit(1);
  }
}

start("api", "apps/api", ["-r", "ts-node/register", "src/main.ts"], { TS_NODE_TRANSPILE_ONLY: "true" });
start("web", "apps/web", [resolve(root, "node_modules/next/dist/bin/next"), "dev", "-p", process.env.WEB_PORT ?? "3000"], { NEXT_DIST_DIR: ".next/local" });

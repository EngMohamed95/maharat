import EmbeddedPostgres from "embedded-postgres";
import { resolve } from "node:path";
import { existsSync } from "node:fs";

// data/postgres was created by another Windows account and cannot be modified here; data/pgdata is a copy owned by this user.
const databaseDir = resolve(process.cwd(), process.env.PG_DATA_DIR ?? "data/pgdata");
const postgres = new EmbeddedPostgres({
  databaseDir,
  user: "maharat",
  password: "local_development_only",
  port: 5432,
  persistent: true,
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
});

// initialise() always runs initdb, which fails on an existing cluster: only run it the first time.
if (!existsSync(resolve(databaseDir, "PG_VERSION"))) await postgres.initialise();
await postgres.start();

try {
  await postgres.createDatabase("maharat");
} catch (error) {
  if (!String(error).includes("already exists")) throw error;
}

console.log("Local PostgreSQL is ready at 127.0.0.1:5432 (database: maharat).");

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await postgres.stop();
  process.exit(0);
}

process.on("SIGINT", () => void stop());
process.on("SIGTERM", () => void stop());
await new Promise(() => {});

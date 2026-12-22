const { createServer } = require("node:http");
const { resolve } = require("node:path");
process.chdir(__dirname);
try {
  process.loadEnvFile(resolve(__dirname, ".env"));
} catch (error) {
  if (error.code !== "ENOENT") console.error("Cannot load app environment", error.code);
}
process.env.NODE_ENV = "production";

let frontend, backend;
function unavailable(res) {
  if (res.headersSent) return res.destroy();
  res.writeHead(503, { "Content-Type": "text/plain", "Retry-After": "10", "Cache-Control": "no-store" });
  res.end("Service temporarily unavailable");
}

// Bind the hosting port before loading either framework. Never forward API requests to Next.
const server = createServer(async (req, res) => {
  const handler = /^\/api(?:\/|\?|$)/.test(req.url) ? backend : frontend;
  if (!handler) return unavailable(res);
  try {
    await handler(req, res);
  } catch {
    unavailable(res);
  }
});

async function startWeb() {
  const web = require("next")({ dev: false, dir: resolve(__dirname, "apps/web") });
  await web.prepare();
  frontend = web.getRequestHandler();
  console.info("Maharat web ready");
}

async function startApi() {
  for (const key of ["DATABASE_URL", "WEB_ORIGIN"]) {
    if (!process.env[key]) {
      console.error("Missing " + key);
      return;
    }
  }
  const { createApi } = require("./apps/api/dist/main.js");
  const api = await createApi();
  try {
    await api.init();
    backend = api.getHttpAdapter().getInstance();
    console.info("Maharat API ready");
  } catch (error) {
    await api.close().catch(() => {});
    throw error;
  }
}

const port = process.env.PORT || "3000";
server.listen(/^\d+$/.test(port) ? Number(port) : port, () => {
  console.info("Maharat HTTP listener ready");
  startWeb().catch(error => console.error("Web startup failed", error.name, error.code));
  startApi().catch(error => console.error("API startup failed", error.name, error.code));
});

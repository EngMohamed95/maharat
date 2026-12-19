const { resolve } = require("node:path");
process.env.NODE_ENV = "production";
for (const key of ["DATABASE_URL", "WEB_ORIGIN"]) {
  if (!process.env[key]) throw new Error("Missing " + key);
}

async function start() {
  const { createApi } = require("./apps/api/dist/main.js");
  const web = require("next")({ dev: false, dir: resolve(__dirname, "apps/web") });
  await web.prepare();
  const handle = web.getRequestHandler();
  const api = await createApi();
  // Dispatch before Nest installs its body parsers and API-specific middleware.
  api.use((req, res, next) => {
    if (/^\/api(?:\/|\?|$)/.test(req.url)) return next();
    return handle(req, res);
  });
  await api.listen(Number(process.env.PORT || 3000), "0.0.0.0");
}

start().catch((error) => {
  console.error("Maharat startup failed", error.message);
  process.exit(1);
});

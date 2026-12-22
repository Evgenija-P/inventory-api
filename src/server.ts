import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createDb } from "./db/client.js";

const config = loadConfig();
const handle = createDb(config.databaseUrl);
const app = buildApp(handle);

app.addHook("onClose", async () => {
  handle.sqlite.close();
});

try {
  await app.listen({ port: config.port, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

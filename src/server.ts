import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createDb } from "./db/client.js";

const config = loadConfig();
const handle = createDb(config.databaseUrl);
const app = buildApp(handle, {
  session: {
    idleMs: config.sessionIdleHours * 60 * 60 * 1000,
    maxMs: config.sessionMaxDays * 24 * 60 * 60 * 1000,
  },
});

app.addHook("onClose", async () => {
  handle.sqlite.close();
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    app.close().then(
      () => process.exit(0),
      (err) => {
        app.log.error(err);
        process.exit(1);
      },
    );
  });
}

try {
  await app.listen({ host: config.host, port: config.port });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

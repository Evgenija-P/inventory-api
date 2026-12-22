import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { buildApp, type AppOptions } from "../src/app.js";
import { createDb } from "../src/db/client.js";

const migrationsFolder = fileURLToPath(new URL("../drizzle", import.meta.url));

// The single test seam: the whole app over in-memory SQLite with real migrations.
export function makeApp(options?: AppOptions) {
  const handle = createDb(":memory:");
  migrate(handle.db, { migrationsFolder });
  const app = buildApp(handle, options);
  return { app, handle };
}

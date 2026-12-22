import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { loadConfig } from "./config.js";
import { createDb } from "./db/client.js";

const { sqlite, db } = createDb(loadConfig().databaseUrl);
migrate(db, { migrationsFolder: "./drizzle" });
sqlite.close();
console.log("Migrations applied.");

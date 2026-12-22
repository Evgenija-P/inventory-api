import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createDb } from "../src/db/client.js";

const migrationsFolder = fileURLToPath(new URL("../drizzle", import.meta.url));

describe("migrations", () => {
  it("apply cleanly to an empty database", () => {
    const { db, sqlite } = createDb(":memory:");
    expect(() => migrate(db, { migrationsFolder })).not.toThrow();
    const applied = sqlite.prepare("SELECT count(*) AS n FROM __drizzle_migrations").get();
    expect(applied).toEqual({ n: 4 });
    sqlite.close();
  });
});

import { describe, expect, it } from "vitest";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createDb } from "../src/db/client.js";

describe("migrations", () => {
  it("apply cleanly to an empty database", () => {
    const { db, sqlite } = createDb(":memory:");
    expect(() => migrate(db, { migrationsFolder: "./drizzle" })).not.toThrow();
    sqlite.close();
  });
});

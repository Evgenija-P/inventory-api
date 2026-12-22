import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db/client.js";

describe("createDb", () => {
  it("creates the parent directory of a file database", () => {
    const root = mkdtempSync(join(tmpdir(), "inventory-"));
    const file = join(root, "nested", "test.db");
    const { sqlite } = createDb(file);
    expect(existsSync(file)).toBe(true);
    sqlite.close();
    rmSync(root, { recursive: true, force: true });
  });
});

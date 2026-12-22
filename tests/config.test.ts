import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("uses defaults", () => {
    expect(loadConfig({})).toEqual({ host: "127.0.0.1", port: 3000, databaseUrl: "./data/inventory.db" });
  });
  it("reads env values", () => {
    expect(loadConfig({ HOST: "0.0.0.0", PORT: "4000", DATABASE_URL: "x.db" })).toEqual({ host: "0.0.0.0", port: 4000, databaseUrl: "x.db" });
  });
  it("rejects an invalid port", () => {
    expect(() => loadConfig({ PORT: "abc" })).toThrow();
  });
});

describe("loadConfig edge cases", () => {
  it("treats an empty PORT as unset", () => {
    expect(loadConfig({ PORT: "" }).port).toBe(3000);
  });
  it.each(["0", "70000", "3.5", "-1"])("rejects PORT=%s", (value) => {
    expect(() => loadConfig({ PORT: value })).toThrow();
  });
});

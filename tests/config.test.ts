import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("uses defaults", () => {
    expect(loadConfig({})).toEqual({
      host: "127.0.0.1",
      port: 3000,
      databaseUrl: "./data/inventory.db",
      sessionIdleHours: 12,
      sessionMaxDays: 7,
    });
  });
  it("reads env values", () => {
    expect(
      loadConfig({
        HOST: "0.0.0.0",
        PORT: "4000",
        DATABASE_URL: "x.db",
        SESSION_IDLE_HOURS: "2",
        SESSION_MAX_DAYS: "30",
      }),
    ).toEqual({
      host: "0.0.0.0",
      port: 4000,
      databaseUrl: "x.db",
      sessionIdleHours: 2,
      sessionMaxDays: 30,
    });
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

describe("loadConfig session limits", () => {
  it("treats empty values as unset", () => {
    const c = loadConfig({ SESSION_IDLE_HOURS: "", SESSION_MAX_DAYS: "" });
    expect([c.sessionIdleHours, c.sessionMaxDays]).toEqual([12, 7]);
  });
  it("accepts fractional values", () => {
    expect(loadConfig({ SESSION_IDLE_HOURS: "0.5" }).sessionIdleHours).toBe(0.5);
  });
  it.each(["abc", "0", "-1", "Infinity", "NaN"])("rejects SESSION_IDLE_HOURS=%s", (value) => {
    expect(() => loadConfig({ SESSION_IDLE_HOURS: value })).toThrow(/SESSION_IDLE_HOURS/);
  });
  it.each(["abc", "0", "-1", "Infinity", "NaN"])("rejects SESSION_MAX_DAYS=%s", (value) => {
    expect(() => loadConfig({ SESSION_MAX_DAYS: value })).toThrow(/SESSION_MAX_DAYS/);
  });
});

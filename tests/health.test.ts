import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { createDb } from "../src/db/client.js";

describe("GET /health", () => {
  const apps: ReturnType<typeof buildApp>[] = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });

  it("returns 200 and ok when the database works", async () => {
    const app = buildApp(createDb(":memory:"));
    apps.push(app);
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("returns 503 when the database is unavailable", async () => {
    const handle = createDb(":memory:");
    const app = buildApp(handle);
    apps.push(app);
    handle.sqlite.close();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: "error" });
  });
});

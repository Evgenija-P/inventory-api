import { afterEach, describe, expect, it } from "vitest";
import { createEmployee } from "../src/employees.js";
import { makeApp } from "./helpers.js";

const apps: ReturnType<typeof makeApp>["app"][] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

async function setup() {
  const made = makeApp();
  apps.push(made.app);
  await createEmployee(made.handle, "Anna", "correct-horse-battery");
  return made;
}

describe("login", () => {
  it("returns a token that works on a protected endpoint", async () => {
    const { app } = await setup();
    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "Anna", password: "correct-horse-battery" },
    });
    expect(login.statusCode).toBe(200);
    const { token, expiresAt } = login.json();
    expect(typeof token).toBe("string");
    expect(Number.isNaN(Date.parse(expiresAt))).toBe(false);

    const me = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ username: "anna" });
    expect(typeof me.json().id).toBe("number");
  });
});

const creds = { username: "Anna", password: "correct-horse-battery" };
const login = (app: Awaited<ReturnType<typeof setup>>["app"], payload: unknown) =>
  app.inject({ method: "POST", url: "/auth/login", payload: payload as object });

describe("login details", () => {
  it("matches the Username regardless of letter case", async () => {
    const { app } = await setup();
    const res = await login(app, { username: "aNNa", password: creds.password });
    expect(res.statusCode).toBe(200);
  });

  it("gives the identical 401 for a wrong password and an unknown Username", async () => {
    const { app } = await setup();
    const wrong = await login(app, { username: "anna", password: "wrong-password-1" });
    const unknown = await login(app, { username: "nobody", password: "wrong-password-1" });
    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(unknown.body).toBe(wrong.body);
  });

  it("returns 400 when username or password is missing", async () => {
    const { app } = await setup();
    expect((await login(app, { username: "anna" })).statusCode).toBe(400);
    expect((await login(app, { password: 5, username: "anna" })).statusCode).toBe(400);
  });

  it("returns 400 for an oversized password", async () => {
    const { app } = await setup();
    const res = await login(app, { username: "anna", password: "x".repeat(257) });
    expect(res.statusCode).toBe(400);
  });
});

describe("protected endpoints", () => {
  it.each([
    ["no header", undefined],
    ["wrong scheme", "Basic abc"],
    ["empty token", "Bearer "],
    ["unknown token", "Bearer not-a-real-token"],
  ])("GET /auth/me returns 401 for %s", async (_name, header) => {
    const { app } = await setup();
    const res = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: header ? { authorization: header } : {},
    });
    expect(res.statusCode).toBe(401);
  });

  it("a route without the public mark stays closed", async () => {
    const { app } = await setup();
    app.get("/forgotten", async () => ({ secret: true }));
    const res = await app.inject({ method: "GET", url: "/forgotten" });
    expect(res.statusCode).toBe(401);
  });

  it("only GET /health and POST /auth/login are public", async () => {
    const { app } = await setup();
    await app.ready();
    expect([...app.publicRoutes].sort()).toEqual(["GET /health", "POST /auth/login"]);
  });

  it("GET /health works without a token", async () => {
    const { app } = await setup();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
  });

  it("rejects a token after the absolute session limit", async () => {
    let now = 1_000_000;
    const made = makeApp({ now: () => now });
    apps.push(made.app);
    await createEmployee(made.handle, "Anna", creds.password);
    const { token } = (await login(made.app, creds)).json();
    const get = () =>
      made.app.inject({ method: "GET", url: "/auth/me", headers: { authorization: `Bearer ${token}` } });
    expect((await get()).statusCode).toBe(200);
    now += 7 * 24 * 60 * 60 * 1000;
    expect((await get()).statusCode).toBe(401);
  });
});

describe("storage", () => {
  it("holds only hashes, never the password or the token", async () => {
    const { app, handle } = await setup();
    const { token } = (await login(app, creds)).json();
    const dump = JSON.stringify([
      handle.sqlite.prepare("SELECT * FROM employees").all(),
      handle.sqlite.prepare("SELECT * FROM sessions").all(),
    ]);
    expect(dump).not.toContain(creds.password);
    expect(dump).not.toContain(token);
    const { token_hash } = handle.sqlite.prepare("SELECT token_hash FROM sessions").get() as {
      token_hash: string;
    };
    expect(token_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

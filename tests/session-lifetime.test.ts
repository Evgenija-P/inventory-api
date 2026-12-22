import { afterEach, describe, expect, it } from "vitest";
import { createEmployee } from "../src/employees.js";
import { makeApp } from "./helpers.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const creds = { username: "Anna", password: "correct-horse-battery" };

const apps: ReturnType<typeof makeApp>["app"][] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

async function setup(session?: { idleMs: number; maxMs: number }) {
  const clock = { now: 1_000_000 };
  const made = makeApp({ now: () => clock.now, session });
  apps.push(made.app);
  await createEmployee(made.handle, creds.username, creds.password);
  const login = () => made.app.inject({ method: "POST", url: "/auth/login", payload: creds });
  const me = (token: string) =>
    made.app.inject({ method: "GET", url: "/auth/me", headers: { authorization: `Bearer ${token}` } });
  return { ...made, clock, login, me };
}

describe("session lifetime", () => {
  it("expires after the idle limit without requests", async () => {
    const { clock, login, me } = await setup();
    const { token } = (await login()).json();
    clock.now += 12 * HOUR - 1;
    expect((await me(token)).statusCode).toBe(200);
    clock.now += 12 * HOUR;
    expect((await me(token)).statusCode).toBe(401);
  });

  it("is kept alive by activity", async () => {
    const { clock, login, me } = await setup();
    const { token } = (await login()).json();
    for (let i = 0; i < 4; i++) {
      clock.now += 11 * HOUR;
      expect((await me(token)).statusCode).toBe(200);
    }
    clock.now += 12 * HOUR;
    expect((await me(token)).statusCode).toBe(401);
  });

  it("expires at the absolute limit even when the Employee stays active", async () => {
    const { clock, login, me } = await setup();
    const { token } = (await login()).json();
    for (let i = 0; i < 13; i++) {
      clock.now += 11 * HOUR;
      expect((await me(token)).statusCode).toBe(200);
    }
    // 143 h so far; the absolute limit is 168 h.
    clock.now += 11 * HOUR;
    expect((await me(token)).statusCode).toBe(200);
    clock.now = 1_000_000 + 7 * DAY;
    expect((await me(token)).statusCode).toBe(401);
  });

  it("does not extend the Session when the token is rejected", async () => {
    const { clock, login, me } = await setup();
    const { token } = (await login()).json();
    clock.now += 13 * HOUR;
    expect((await me(token)).statusCode).toBe(401);
    clock.now -= 2 * HOUR;
    expect((await me(token)).statusCode).toBe(200);
  });

  it("uses limits from the options", async () => {
    const { clock, login, me } = await setup({ idleMs: HOUR, maxMs: 3 * HOUR });
    const { token } = (await login()).json();
    clock.now += HOUR;
    expect((await me(token)).statusCode).toBe(401);
  });
});

describe("login expiry time", () => {
  it("is the idle limit when it is shorter than the absolute limit", async () => {
    const { clock, login } = await setup();
    const { expiresAt } = (await login()).json();
    expect(Date.parse(expiresAt)).toBe(clock.now + 12 * HOUR);
  });

  it("is the absolute limit when it is shorter than the idle limit", async () => {
    const { clock, login } = await setup({ idleMs: 10 * HOUR, maxMs: 2 * HOUR });
    const { expiresAt } = (await login()).json();
    expect(Date.parse(expiresAt)).toBe(clock.now + 2 * HOUR);
  });
});

describe("expired Session cleanup", () => {
  const count = (h: Awaited<ReturnType<typeof setup>>["handle"]) =>
    (h.sqlite.prepare("SELECT COUNT(*) AS n FROM sessions").get() as { n: number }).n;

  it("deletes idle-expired and absolute-expired Sessions at login, keeps valid ones", async () => {
    const { clock, handle, login, me } = await setup();
    await login(); // never used again: idle-expired
    const { token: busy } = (await login()).json(); // kept active: absolute-expired
    for (let i = 0; i < 15; i++) {
      clock.now += 11 * HOUR;
      expect((await me(busy)).statusCode).toBe(200);
    }
    clock.now = 1_000_000 + 7 * DAY + HOUR;
    const { token: live } = (await login()).json();
    expect(count(handle)).toBe(1);
    expect((await me(live)).statusCode).toBe(200);
  });

  it("does not delete a Session that is still valid", async () => {
    const { clock, handle, login } = await setup();
    await login();
    clock.now += 11 * HOUR;
    await login();
    expect(count(handle)).toBe(2);
  });
});

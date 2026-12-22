import { afterEach, describe, expect, it } from "vitest";
import { createEmployee } from "../src/employees.js";
import { makeApp } from "./helpers.js";

const apps: ReturnType<typeof makeApp>["app"][] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

const PASSWORD = "correct-horse-battery";
const MINUTE = 60_000;

async function setup() {
  let time = Date.parse("2026-01-01T00:00:00Z");
  const made = makeApp({ now: () => time });
  apps.push(made.app);
  await createEmployee(made.handle, "Anna", PASSWORD);
  await createEmployee(made.handle, "Boris", PASSWORD);
  const login = (username: string, password: string, address = "10.0.0.1") =>
    made.app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username, password },
      remoteAddress: address,
    });
  const fail = async (times: number, username = "Anna", address = "10.0.0.1") => {
    for (let i = 0; i < times; i++) await login(username, "wrong-password-x", address);
  };
  return { ...made, login, fail, advance: (ms: number) => (time += ms) };
}

// Every login attempt runs a real scrypt hash, so these tests are slow under parallel load.
describe("login throttle", { timeout: 30_000 }, () => {
  it("answers 429 with Retry-After on the eleventh attempt after ten failures", async () => {
    const { login, fail } = await setup();
    await fail(10);
    const res = await login("Anna", "wrong-password-x");
    expect(res.statusCode).toBe(429);
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
    expect(Number(res.headers["retry-after"])).toBeLessThanOrEqual(15 * 60);
  });

  it("still answers 401 on the tenth attempt", async () => {
    const { login, fail } = await setup();
    await fail(9);
    expect((await login("Anna", "wrong-password-x")).statusCode).toBe(401);
  });

  it("does not log in with the correct password while throttled", async () => {
    const { login, fail } = await setup();
    await fail(10);
    const res = await login("Anna", PASSWORD);
    expect(res.statusCode).toBe(429);
    expect(res.json().token).toBeUndefined();
  });

  it("throttles an unknown Username the same way, so it reveals nothing", async () => {
    const { login, fail } = await setup();
    await fail(10, "nobody");
    expect((await login("nobody", "wrong-password-x")).statusCode).toBe(429);
  });

  it("ignores letter case of the Username when counting", async () => {
    const { login, fail } = await setup();
    await fail(5, "anna");
    await fail(5, "ANNA");
    expect((await login("Anna", PASSWORD)).statusCode).toBe(429);
  });

  it("does not block a different Username from the same address", async () => {
    const { login, fail } = await setup();
    await fail(10, "Anna");
    expect((await login("Boris", PASSWORD)).statusCode).toBe(200);
  });

  it("does not block the same Username from a different address", async () => {
    const { login, fail } = await setup();
    await fail(10, "Anna", "10.0.0.1");
    expect((await login("Anna", PASSWORD, "10.0.0.2")).statusCode).toBe(200);
  });

  it("counts parallel attempts, so a burst cannot get past the limit", async () => {
    const { login } = await setup();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => login("Anna", "wrong-password-x")),
    );
    const throttled = results.filter((r) => r.statusCode === 429).length;
    expect(throttled).toBe(10);
  });

  it("resets the counter after a successful login", async () => {
    const { login, fail } = await setup();
    await fail(9);
    expect((await login("Anna", PASSWORD)).statusCode).toBe(200);
    await fail(9);
    expect((await login("Anna", "wrong-password-x")).statusCode).toBe(401);
  });

  it("allows attempts again after the 15 minute window passes", async () => {
    const { login, fail, advance } = await setup();
    await fail(10);
    expect((await login("Anna", PASSWORD)).statusCode).toBe(429);
    advance(15 * MINUTE + 1);
    expect((await login("Anna", PASSWORD)).statusCode).toBe(200);
  });

  it("does not count failures older than 15 minutes", async () => {
    const { login, fail, advance } = await setup();
    await fail(9);
    advance(15 * MINUTE + 1);
    await fail(9);
    expect((await login("Anna", "wrong-password-x")).statusCode).toBe(401);
  });
});

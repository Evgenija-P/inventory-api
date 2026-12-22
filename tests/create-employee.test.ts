import { afterEach, describe, expect, it } from "vitest";
import { createEmployee } from "../src/employees.js";
import { makeApp } from "./helpers.js";

const apps: ReturnType<typeof makeApp>["app"][] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

const admin = { username: "Anna", password: "correct-horse-battery" };

async function setup() {
  const made = makeApp();
  apps.push(made.app);
  await createEmployee(made.handle, admin.username, admin.password);
  const token: string = (
    await made.app.inject({ method: "POST", url: "/auth/login", payload: admin })
  ).json().token;
  const create = (payload: unknown, withToken = true) =>
    made.app.inject({
      method: "POST",
      url: "/employees",
      payload: payload as object,
      headers: withToken ? { authorization: `Bearer ${token}` } : {},
    });
  return { ...made, token, create };
}

describe("POST /employees", () => {
  it("creates an Employee and returns 201 with id and Username, never the password", async () => {
    const { create } = await setup();
    const res = await create({ username: "Boris", password: "another-long-password" });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body).toEqual({ id: expect.any(Number), username: "boris" });
    expect(res.body).not.toContain("another-long-password");
  });

  it("lets the new Employee log in with the Username and password that were sent", async () => {
    const { app, create } = await setup();
    await create({ username: "Boris", password: "another-long-password" });
    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "boris", password: "another-long-password" },
    });
    expect(login.statusCode).toBe(200);
  });

  it("returns 409 for a taken Username, ignoring letter case", async () => {
    const { create } = await setup();
    expect((await create({ username: "ANNA", password: "another-long-password" })).statusCode).toBe(409);
    expect((await create({ username: "anna", password: "another-long-password" })).statusCode).toBe(409);
  });

  it("returns 400 for a password shorter than 10 or longer than 128 characters", async () => {
    const { create } = await setup();
    expect((await create({ username: "Boris", password: "123456789" })).statusCode).toBe(400);
    expect((await create({ username: "Boris", password: "x".repeat(129) })).statusCode).toBe(400);
  });

  it("accepts passwords of exactly 10 and 128 characters", async () => {
    const { create } = await setup();
    expect((await create({ username: "ten", password: "x".repeat(10) })).statusCode).toBe(201);
    expect((await create({ username: "max", password: "x".repeat(128) })).statusCode).toBe(201);
  });

  it("returns 400 for missing or non-string fields", async () => {
    const { create } = await setup();
    expect((await create({ password: "another-long-password" })).statusCode).toBe(400);
    expect((await create({ username: "Boris" })).statusCode).toBe(400);
    expect((await create({ username: 123, password: "another-long-password" })).statusCode).toBe(400);
    expect((await create({ username: "Boris", password: 1234567890 })).statusCode).toBe(400);
    expect((await create({ username: "  ", password: "another-long-password" })).statusCode).toBe(400);
  });

  it("returns 401 without a valid Session", async () => {
    const { create, app } = await setup();
    expect((await create({ username: "Boris", password: "another-long-password" }, false)).statusCode).toBe(401);
    const bad = await app.inject({
      method: "POST",
      url: "/employees",
      payload: { username: "Boris", password: "another-long-password" },
      headers: { authorization: "Bearer nope" },
    });
    expect(bad.statusCode).toBe(401);
  });
});

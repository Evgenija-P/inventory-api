import { afterEach, describe, expect, it } from "vitest";
import { createEmployee } from "../src/employees.js";
import { makeApp } from "./helpers.js";

const apps: ReturnType<typeof makeApp>["app"][] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

const creds = { username: "Anna", password: "correct-horse-battery" };

async function setup() {
  const made = makeApp();
  apps.push(made.app);
  await createEmployee(made.handle, creds.username, creds.password);
  const loginToken = async (): Promise<string> =>
    (await made.app.inject({ method: "POST", url: "/auth/login", payload: creds })).json().token;
  const call = (method: "GET" | "POST", url: string, token?: string) =>
    made.app.inject({ method, url, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { ...made, loginToken, call };
}

describe("logout", () => {
  it("ends the current Session and returns 204", async () => {
    const { loginToken, call } = await setup();
    const token = await loginToken();
    const res = await call("POST", "/auth/logout", token);
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe("");
  });

  it("makes the token fail with 401 on every protected endpoint, including a second logout", async () => {
    const { loginToken, call } = await setup();
    const token = await loginToken();
    await call("POST", "/auth/logout", token);
    expect((await call("GET", "/auth/me", token)).statusCode).toBe(401);
    expect((await call("POST", "/auth/logout", token)).statusCode).toBe(401);
  });

  it("keeps another Session of the same Employee working", async () => {
    const { loginToken, call } = await setup();
    const first = await loginToken();
    const second = await loginToken();
    expect((await call("POST", "/auth/logout", first)).statusCode).toBe(204);
    expect((await call("GET", "/auth/me", second)).statusCode).toBe(200);
  });

  it("returns 401 without a valid token", async () => {
    const { call } = await setup();
    expect((await call("POST", "/auth/logout")).statusCode).toBe(401);
    expect((await call("POST", "/auth/logout", "not-a-real-token")).statusCode).toBe(401);
  });
});

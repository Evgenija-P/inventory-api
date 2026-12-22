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
  await createEmployee(made.handle, "Boris", "another-long-password");
  const login = async (creds: { username: string; password: string }) => ({
    authorization: `Bearer ${
      (await made.app.inject({ method: "POST", url: "/auth/login", payload: creds })).json().token
    }`,
  });
  const auth = await login({ username: "Anna", password: "correct-horse-battery" });
  const productId: number = (
    await made.app.inject({
      method: "POST",
      url: "/products",
      payload: { name: "Flour", article: "FL-1", unit: "kg" },
      headers: auth,
    })
  ).json().id;
  const post = (kind: "receipts" | "write-offs", payload: unknown, id: number | string = productId, withToken = true) =>
    made.app.inject({
      method: "POST",
      url: `/products/${id}/${kind}`,
      payload: payload as object,
      headers: withToken ? auth : {},
    });
  const receipt = (payload: unknown) => post("receipts", payload);
  const writeOff = (payload: unknown, id: number | string = productId, withToken = true) =>
    post("write-offs", payload, id, withToken);
  const stock = async () =>
    (await made.app.inject({ method: "GET", url: `/products/${productId}`, headers: auth })).json()
      .stockLevel;
  return { ...made, auth, productId, receipt, writeOff, stock, login };
}

describe("POST /products/:id/write-offs", () => {
  it("records a Write-off and returns 201 with the Movement and its Recorder", async () => {
    const { receipt, writeOff } = await setup();
    await receipt({ quantity: 10 });
    const res = await writeOff({ quantity: 4, note: "Spoiled" });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      id: expect.any(Number),
      type: "write-off",
      quantity: 4,
      note: "Spoiled",
      recordedAt: expect.any(String),
      recorder: { id: expect.any(Number), username: "anna" },
    });
  });

  it("makes the Stock level Receipts minus Write-offs", async () => {
    const { receipt, writeOff, stock } = await setup();
    await receipt({ quantity: 10 });
    await receipt({ quantity: 0.5 });
    await writeOff({ quantity: 4 });
    await writeOff({ quantity: 0.25 });
    expect(await stock()).toBe(6.25);
  });

  it("returns 409 with the current Stock level for a Write-off larger than the Stock level", async () => {
    const { receipt, writeOff, stock } = await setup();
    await receipt({ quantity: 3 });
    const res = await writeOff({ quantity: 3.001 });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: expect.any(String), stockLevel: 3 });
    expect(await stock()).toBe(3);
  });

  it("returns 409 for a Write-off of a Product with no stock", async () => {
    const { writeOff, stock } = await setup();
    const res = await writeOff({ quantity: 1 });
    expect(res.statusCode).toBe(409);
    expect(res.json().stockLevel).toBe(0);
    expect(await stock()).toBe(0);
  });

  it("accepts a Write-off equal to the whole Stock level", async () => {
    const { receipt, writeOff, stock } = await setup();
    await receipt({ quantity: 2.5 });
    expect((await writeOff({ quantity: 2.5 })).statusCode).toBe(201);
    expect(await stock()).toBe(0);
  });

  it("never takes the Stock level below zero when Write-offs arrive at the same time", async () => {
    const { receipt, writeOff, stock } = await setup();
    await receipt({ quantity: 10 });
    const results = await Promise.all(Array.from({ length: 25 }, () => writeOff({ quantity: 1 })));
    const codes = results.map((r) => r.statusCode);
    expect(codes.filter((c) => c === 201)).toHaveLength(10);
    expect(codes.filter((c) => c === 409)).toHaveLength(15);
    expect(await stock()).toBe(0);
  });

  it("fixes a wrong Receipt with a Write-off that has a note", async () => {
    const { receipt, writeOff, stock } = await setup();
    await receipt({ quantity: 100 });
    expect((await writeOff({ quantity: 100, note: "Wrong Receipt, typo" })).statusCode).toBe(201);
    expect(await stock()).toBe(0);
  });

  it("applies the same input rules as a Receipt", async () => {
    const { receipt, writeOff, stock } = await setup();
    await receipt({ quantity: 5 });
    for (const quantity of [0, -1, "1", null, [1], undefined, 0.0001, 1e21]) {
      expect((await writeOff({ quantity })).statusCode).toBe(400);
    }
    expect((await writeOff({ quantity: 1, note: "n".repeat(201) })).statusCode).toBe(400);
    expect((await writeOff({ quantity: 1, note: 5 })).statusCode).toBe(400);
    expect((await writeOff({ quantity: 1, note: "n".repeat(200) })).statusCode).toBe(201);
    expect((await writeOff({ quantity: 1 })).json().note).toBeNull();
    expect(await stock()).toBe(3);
  });

  it("returns 404 for an unknown or malformed Product id, even with bad input", async () => {
    const { writeOff } = await setup();
    expect((await writeOff({ quantity: 1 }, 999)).statusCode).toBe(404);
    expect((await writeOff({ quantity: 1 }, "abc")).statusCode).toBe(404);
    expect((await writeOff({ quantity: -1 }, 999)).statusCode).toBe(404);
  });

  it("returns 401 without a valid Session and records nothing", async () => {
    const { app, receipt, writeOff, stock } = await setup();
    await receipt({ quantity: 5 });
    expect((await writeOff({ quantity: 1 }, undefined, false)).statusCode).toBe(401);
    expect(await stock()).toBe(5);
    expect([...app.publicRoutes].sort()).toEqual(["GET /health", "POST /auth/login"]);
  });

  it("records the logged-in Employee as Recorder and ignores a Recorder in the body", async () => {
    const { app, productId, receipt, login } = await setup();
    await receipt({ quantity: 5 });
    const boris = await login({ username: "Boris", password: "another-long-password" });
    const res = await app.inject({
      method: "POST",
      url: `/products/${productId}/write-offs`,
      payload: { quantity: 1, recorder: { id: 1, username: "anna" }, recorderId: 1 },
      headers: boris,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().recorder.username).toBe("boris");
  });
});

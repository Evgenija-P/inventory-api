import { afterEach, describe, expect, it } from "vitest";
import { createEmployee } from "../src/employees.js";
import { makeApp } from "./helpers.js";

const apps: ReturnType<typeof makeApp>["app"][] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

const anna = { username: "Anna", password: "correct-horse-battery" };

async function setup() {
  const made = makeApp();
  apps.push(made.app);
  await createEmployee(made.handle, anna.username, anna.password);
  await createEmployee(made.handle, "Boris", "another-long-password");
  const login = async (creds: { username: string; password: string }) => ({
    authorization: `Bearer ${
      (await made.app.inject({ method: "POST", url: "/auth/login", payload: creds })).json().token
    }`,
  });
  const auth = await login(anna);
  const productId: number = (
    await made.app.inject({
      method: "POST",
      url: "/products",
      payload: { name: "Flour", article: "FL-1", unit: "kg" },
      headers: auth,
    })
  ).json().id;
  const receipt = (payload: unknown, id: number | string = productId, withToken = true) =>
    made.app.inject({
      method: "POST",
      url: `/products/${id}/receipts`,
      payload: payload as object,
      headers: withToken ? auth : {},
    });
  const stock = async () =>
    (await made.app.inject({ method: "GET", url: `/products/${productId}`, headers: auth })).json()
      .stockLevel;
  return { ...made, auth, productId, receipt, stock, login };
}

describe("POST /products/:id/receipts", () => {
  it("records a Receipt and returns 201 with the Movement and its Recorder", async () => {
    const { receipt } = await setup();
    const before = Date.now();
    const res = await receipt({ quantity: 5, note: "Delivery" });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body).toEqual({
      id: expect.any(Number),
      type: "receipt",
      quantity: 5,
      note: "Delivery",
      recordedAt: expect.any(String),
      recorder: { id: expect.any(Number), username: "anna" },
    });
    expect(new Date(body.recordedAt).getTime()).toBeGreaterThanOrEqual(before);
  });

  it("makes the Stock level the sum of the Receipts", async () => {
    const { receipt, stock } = await setup();
    expect(await stock()).toBe(0);
    await receipt({ quantity: 5 });
    await receipt({ quantity: 2.5 });
    expect(await stock()).toBe(7.5);
  });

  it("accepts a fractional quantity and returns it unchanged", async () => {
    const { receipt, stock } = await setup();
    for (const quantity of [2.5, 0.001, 1.005, 0.1, 123456.789]) {
      const res = await receipt({ quantity });
      expect(res.statusCode).toBe(201);
      expect(res.json().quantity).toBe(quantity);
    }
    expect(await stock()).toBeCloseTo(2.5 + 0.001 + 1.005 + 0.1 + 123456.789, 6);
  });

  it("has no rounding drift after many small Receipts", async () => {
    const { receipt, stock } = await setup();
    for (let i = 0; i < 10; i++) await receipt({ quantity: 0.1 });
    expect(await stock()).toBe(1);
  });

  it("returns a null note when none is sent", async () => {
    const { receipt } = await setup();
    expect((await receipt({ quantity: 1 })).json().note).toBeNull();
  });

  it("returns 400 for a quantity that is not a number greater than zero", async () => {
    const { receipt, stock } = await setup();
    for (const quantity of [0, -1, "5", null, true, [1], {}, undefined]) {
      expect((await receipt({ quantity })).statusCode).toBe(400);
    }
    expect((await receipt({})).statusCode).toBe(400);
    expect((await receipt(undefined)).statusCode).toBe(400);
    expect(await stock()).toBe(0);
  });

  it("returns 400 for more than 3 decimal places or an absurdly large quantity", async () => {
    const { receipt, stock } = await setup();
    for (const quantity of [0.0001, 1.2345, 0.0005, 1234567890.1234, 1e21, 1e300]) {
      expect((await receipt({ quantity })).statusCode).toBe(400);
    }
    expect(await stock()).toBe(0);
  });

  it("accepts a note of 200 characters and refuses 201 or a non-string", async () => {
    const { receipt } = await setup();
    expect((await receipt({ quantity: 1, note: "n".repeat(200) })).statusCode).toBe(201);
    expect((await receipt({ quantity: 1, note: "😀".repeat(200) })).statusCode).toBe(201);
    expect((await receipt({ quantity: 1, note: "n".repeat(201) })).statusCode).toBe(400);
    expect((await receipt({ quantity: 1, note: 5 })).statusCode).toBe(400);
  });

  it("records the logged-in Employee as Recorder and ignores a Recorder in the body", async () => {
    const { app, productId, login } = await setup();
    const boris = await login({ username: "Boris", password: "another-long-password" });
    const res = await app.inject({
      method: "POST",
      url: `/products/${productId}/receipts`,
      payload: { quantity: 1, recorder: { id: 1, username: "anna" }, recorderId: 1, username: "anna" },
      headers: boris,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().recorder).toEqual({ id: expect.any(Number), username: "boris" });
    expect(res.json().recorder.id).not.toBe(1);
  });

  it("returns 404 for an unknown or malformed Product id, even with bad input", async () => {
    const { receipt } = await setup();
    expect((await receipt({ quantity: 1 }, 999)).statusCode).toBe(404);
    expect((await receipt({ quantity: 1 }, "abc")).statusCode).toBe(404);
    expect((await receipt({ quantity: -1 }, 999)).statusCode).toBe(404);
  });

  it("returns 401 without a valid Session and records nothing", async () => {
    const { receipt, stock, app } = await setup();
    expect((await receipt({ quantity: 1 }, undefined, false)).statusCode).toBe(401);
    expect(await stock()).toBe(0);
    expect([...app.publicRoutes].sort()).toEqual(["GET /health", "POST /auth/login"]);
  });

  it("has no route to edit or delete a Movement", async () => {
    const { app, auth, receipt, productId } = await setup();
    const { id } = (await receipt({ quantity: 1 })).json();
    for (const method of ["PATCH", "PUT", "DELETE"] as const) {
      for (const url of [`/movements/${id}`, `/products/${productId}/receipts/${id}`]) {
        expect((await app.inject({ method, url, headers: auth })).statusCode).toBe(404);
      }
    }
  });
});

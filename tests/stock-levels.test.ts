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
  const token = (
    await made.app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "Anna", password: "correct-horse-battery" },
    })
  ).json().token;
  const auth = { authorization: `Bearer ${token}` };
  const createProduct = async (name: string, article: string, unit = "pcs") =>
    (
      await made.app.inject({
        method: "POST",
        url: "/products",
        payload: { name, article, unit },
        headers: auth,
      })
    ).json().id as number;
  const move = (kind: "receipts" | "write-offs", id: number, quantity: number) =>
    made.app.inject({ method: "POST", url: `/products/${id}/${kind}`, payload: { quantity }, headers: auth });
  const list = () => made.app.inject({ method: "GET", url: "/products", headers: auth });
  return { ...made, auth, createProduct, move, list };
}

describe("GET /products", () => {
  it("returns 401 without a valid Session", async () => {
    const { app } = await setup();
    expect((await app.inject({ method: "GET", url: "/products" })).statusCode).toBe(401);
    expect(
      (await app.inject({ method: "GET", url: "/products", headers: { authorization: "Bearer nope" } }))
        .statusCode,
    ).toBe(401);
  });

  it("returns an empty list when there are no Products", async () => {
    const { list } = await setup();
    const res = await list();
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });

  it("returns every Product with article, name, unit and Stock level, sorted by name", async () => {
    const { createProduct, move, list } = await setup();
    const sugar = await createProduct("Sugar", "SU-1", "kg");
    const flour = await createProduct("Flour", "FL-1", "kg");
    await createProduct("Rope", "RP-1", "m");
    await move("receipts", flour, 10);
    await move("receipts", sugar, 2.5);
    const res = await list();
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      { id: flour, name: "Flour", article: "fl-1", unit: "kg", stockLevel: 10 },
      { id: expect.any(Number), name: "Rope", article: "rp-1", unit: "m", stockLevel: 0 },
      { id: sugar, name: "Sugar", article: "su-1", unit: "kg", stockLevel: 2.5 },
    ]);
  });

  it("sorts names ignoring letter case", async () => {
    const { createProduct, list } = await setup();
    await createProduct("beta", "B-1");
    await createProduct("Alpha", "A-1");
    await createProduct("Gamma", "G-1");
    expect((await list()).json().map((p: { name: string }) => p.name)).toEqual(["Alpha", "beta", "Gamma"]);
  });

  it("keeps Products with Stock level zero in the list", async () => {
    const { createProduct, move, list } = await setup();
    const id = await createProduct("Flour", "FL-1", "kg");
    await move("receipts", id, 3);
    await move("write-offs", id, 3);
    expect((await list()).json()).toEqual([
      { id, name: "Flour", article: "fl-1", unit: "kg", stockLevel: 0 },
    ]);
  });

  it("makes each Stock level its Receipts minus its Write-offs", async () => {
    const { createProduct, move, list } = await setup();
    const a = await createProduct("A", "A-1", "kg");
    const b = await createProduct("B", "B-1", "kg");
    await move("receipts", a, 10);
    await move("receipts", a, 0.5);
    await move("write-offs", a, 4);
    await move("write-offs", a, 0.25);
    await move("receipts", b, 7);
    const levels = Object.fromEntries(
      (await list()).json().map((p: { id: number; stockLevel: number }) => [p.id, p.stockLevel]),
    );
    expect(levels).toEqual({ [a]: 6.25, [b]: 7 });
  });

  it("returns all Products in one answer without paging", async () => {
    const { createProduct, list } = await setup();
    for (let i = 0; i < 60; i++) await createProduct(`P${String(i).padStart(2, "0")}`, `P-${i}`);
    expect((await list()).json()).toHaveLength(60);
  });
});

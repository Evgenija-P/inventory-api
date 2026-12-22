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
  const login = async (username: string) => {
    await createEmployee(made.handle, username, "correct-horse-battery");
    const token = (
      await made.app.inject({
        method: "POST",
        url: "/auth/login",
        payload: { username, password: "correct-horse-battery" },
      })
    ).json().token;
    return { authorization: `Bearer ${token}` };
  };
  const auth = await login("Anna");
  const createProduct = async (name: string, article: string, unit = "pcs") =>
    (
      await made.app.inject({
        method: "POST",
        url: "/products",
        payload: { name, article, unit },
        headers: auth,
      })
    ).json().id as number;
  const move = (
    kind: "receipts" | "write-offs",
    id: number,
    quantity: number,
    note?: string,
    headers = auth,
  ) => made.app.inject({ method: "POST", url: `/products/${id}/${kind}`, payload: { quantity, note }, headers });
  const history = (id: number | string, query = "", headers = auth) =>
    made.app.inject({ method: "GET", url: `/products/${id}/movements${query}`, headers });
  return { ...made, auth, login, createProduct, move, history };
}

describe("GET /products/:id/movements", () => {
  it("returns 401 without a valid Session", async () => {
    const { app, createProduct } = await setup();
    const id = await createProduct("Flour", "FL-1");
    expect((await app.inject({ method: "GET", url: `/products/${id}/movements` })).statusCode).toBe(401);
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/products/${id}/movements`,
          headers: { authorization: "Bearer nope" },
        })
      ).statusCode,
    ).toBe(401);
  });

  it("returns 404 for an unknown or malformed Product id", async () => {
    const { history } = await setup();
    expect((await history(999)).statusCode).toBe(404);
    expect((await history("abc")).statusCode).toBe(404);
  });

  it("returns an empty list and total 0 for a Product with no Movement", async () => {
    const { createProduct, history } = await setup();
    const id = await createProduct("Flour", "FL-1");
    const res = await history(id);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ items: [], total: 0, limit: 50, offset: 0 });
  });

  it("shows id, type, quantity, note, time and Recorder of each Movement, newest first", async () => {
    const { createProduct, move, history, login } = await setup();
    const bob = await login("Bob");
    const id = await createProduct("Flour", "FL-1", "kg");
    const first = (await move("receipts", id, 10.5, "opening stock")).json();
    const second = (await move("write-offs", id, 2, undefined, bob)).json();
    const res = await history(id);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.total).toBe(2);
    expect(body.items).toEqual([
      {
        id: second.id,
        type: "write-off",
        quantity: 2,
        note: null,
        recordedAt: second.recordedAt,
        recorder: { id: second.recorder.id, username: "bob" },
      },
      {
        id: first.id,
        type: "receipt",
        quantity: 10.5,
        note: "opening stock",
        recordedAt: first.recordedAt,
        recorder: { id: first.recorder.id, username: "anna" },
      },
    ]);
    expect(second.recorder.id).not.toBe(first.recorder.id);
  });

  it("never shows Movements of other Products", async () => {
    const { createProduct, move, history } = await setup();
    const a = await createProduct("A", "A-1");
    const b = await createProduct("B", "B-1");
    await move("receipts", a, 1);
    await move("receipts", b, 2);
    await move("receipts", b, 3);
    const res = (await history(a)).json();
    expect(res.total).toBe(1);
    expect(res.items.map((m: { quantity: number }) => m.quantity)).toEqual([1]);
  });

  it("pages with limit and offset and reports the total", async () => {
    const { createProduct, move, history } = await setup();
    const id = await createProduct("Flour", "FL-1");
    for (let q = 1; q <= 5; q++) await move("receipts", id, q);
    const quantities = async (query: string) =>
      (await history(id, query)).json().items.map((m: { quantity: number }) => m.quantity);
    expect(await quantities("?limit=2")).toEqual([5, 4]);
    expect(await quantities("?limit=2&offset=2")).toEqual([3, 2]);
    expect(await quantities("?limit=2&offset=4")).toEqual([1]);
    expect(await quantities("?offset=10")).toEqual([]);
    const page = (await history(id, "?limit=2&offset=2")).json();
    expect(page).toMatchObject({ total: 5, limit: 2, offset: 2 });
  });

  it("uses limit 50 by default and accepts limit 200", async () => {
    const { createProduct, move, history } = await setup();
    const id = await createProduct("Flour", "FL-1");
    for (let i = 0; i < 55; i++) await move("receipts", id, 1);
    const def = (await history(id)).json();
    expect(def.items).toHaveLength(50);
    expect(def.total).toBe(55);
    const max = await history(id, "?limit=200");
    expect(max.statusCode).toBe(200);
    expect(max.json().items).toHaveLength(55);
  });

  it("returns 400 for a limit above 200 or an invalid limit or offset", async () => {
    const { createProduct, history } = await setup();
    const id = await createProduct("Flour", "FL-1");
    for (const query of ["?limit=201", "?limit=0", "?limit=-1", "?limit=abc", "?offset=-1", "?offset=1.5", "?offset=x"]) {
      const res = await history(id, query);
      expect(res.statusCode, query).toBe(400);
      expect(res.json().error).toEqual(expect.any(String));
    }
  });

  it("has no route that lists the Movements of all Products", async () => {
    const { app, auth } = await setup();
    for (const url of ["/movements", "/products/movements"]) {
      const res = await app.inject({ method: "GET", url, headers: auth });
      expect(res.statusCode, url).toBe(404);
    }
  });
});

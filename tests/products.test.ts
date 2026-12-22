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
  const token: string = (
    await made.app.inject({ method: "POST", url: "/auth/login", payload: anna })
  ).json().token;
  const auth = { authorization: `Bearer ${token}` };
  const create = (payload: unknown, withToken = true) =>
    made.app.inject({
      method: "POST",
      url: "/products",
      payload: payload as object,
      headers: withToken ? auth : {},
    });
  const get = (id: number | string, withToken = true) =>
    made.app.inject({ method: "GET", url: `/products/${id}`, headers: withToken ? auth : {} });
  return { ...made, auth, create, get };
}

const valid = { name: "Flour", article: "FL-1", unit: "kg" };

describe("POST /products", () => {
  it("creates a Product and returns 201 with Stock level 0", async () => {
    const { create } = await setup();
    const res = await create(valid);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      id: expect.any(Number),
      name: "Flour",
      article: "fl-1",
      unit: "kg",
      stockLevel: 0,
    });
  });

  it("trims name, Article and Unit of measure", async () => {
    const { create } = await setup();
    const res = await create({ name: "  Flour ", article: " FL-1  ", unit: " kg " });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ name: "Flour", article: "fl-1", unit: "kg" });
  });

  it("returns 400 for empty, missing or non-string fields", async () => {
    const { create } = await setup();
    for (const field of ["name", "article", "unit"] as const) {
      expect((await create({ ...valid, [field]: "   " })).statusCode).toBe(400);
      expect((await create({ ...valid, [field]: 5 })).statusCode).toBe(400);
      const { [field]: _omitted, ...rest } = valid;
      expect((await create(rest)).statusCode).toBe(400);
    }
    expect((await create({})).statusCode).toBe(400);
  });

  it("accepts a Unit of measure of 20 characters and refuses 21", async () => {
    const { create } = await setup();
    expect((await create({ ...valid, unit: "x".repeat(20) })).statusCode).toBe(201);
    const res = await create({ ...valid, article: "FL-2", unit: "x".repeat(21) });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: expect.any(String) });
  });

  it("accepts a name and an Article of 200 characters and refuses 201", async () => {
    const { create } = await setup();
    expect((await create({ name: "n".repeat(200), article: "a".repeat(200), unit: "kg" })).statusCode).toBe(201);
    expect((await create({ name: "n".repeat(201), article: "b", unit: "kg" })).statusCode).toBe(400);
    expect((await create({ name: "n", article: "c".repeat(201), unit: "kg" })).statusCode).toBe(400);
  });

  it("counts the Unit of measure in characters, not UTF-16 units", async () => {
    const { create } = await setup();
    expect((await create({ ...valid, unit: "😀".repeat(20) })).statusCode).toBe(201);
  });

  it("returns 409 for a taken Article, ignoring letter case", async () => {
    const { create } = await setup();
    expect((await create(valid)).statusCode).toBe(201);
    expect((await create({ ...valid, article: "fl-1" })).statusCode).toBe(409);
    expect((await create({ ...valid, article: " Fl-1 " })).statusCode).toBe(409);
  });

  it("returns 401 without a valid Session", async () => {
    const { create } = await setup();
    expect((await create(valid, false)).statusCode).toBe(401);
  });
});

describe("GET /products/:id", () => {
  it("returns the Product with its Stock level", async () => {
    const { create, get } = await setup();
    const { id } = (await create(valid)).json();
    const res = await get(id);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id, name: "Flour", article: "fl-1", unit: "kg", stockLevel: 0 });
  });

  it("returns the Article in normalized lower-case form", async () => {
    const { create, get } = await setup();
    const { id } = (await create({ ...valid, article: "AB-1" })).json();
    expect((await get(id)).json().article).toBe("ab-1");
  });

  it("returns 404 for an unknown or malformed id", async () => {
    const { get } = await setup();
    expect((await get(999)).statusCode).toBe(404);
    expect((await get("abc")).statusCode).toBe(404);
    expect((await get("9007199254740993")).statusCode).toBe(404);
  });

  it("returns 401 without a valid Session", async () => {
    const { create, get } = await setup();
    const { id } = (await create(valid)).json();
    expect((await get(id, false)).statusCode).toBe(401);
  });
});

describe("Product routes surface", () => {
  it("has no route to delete a Product and adds no public route", async () => {
    const { app, create, auth } = await setup();
    const { id } = (await create(valid)).json();
    const del = await app.inject({ method: "DELETE", url: `/products/${id}`, headers: auth });
    expect(del.statusCode).toBe(404);
    expect([...app.publicRoutes].sort()).toEqual(["GET /health", "POST /auth/login"]);
  });
});

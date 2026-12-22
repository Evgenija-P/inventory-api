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
  const patch = (id: number | string, payload: unknown, withToken = true) =>
    made.app.inject({
      method: "PATCH",
      url: `/products/${id}`,
      payload: payload as object,
      headers: withToken ? auth : {},
    });
  const receive = (id: number, quantity = 1) =>
    made.app.inject({
      method: "POST",
      url: `/products/${id}/receipts`,
      payload: { quantity },
      headers: auth,
    });
  return { ...made, auth, create, get, patch, receive };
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

describe("PATCH /products/:id", () => {
  it("changes the name and returns the Product with its Stock level", async () => {
    const { create, patch, receive, get } = await setup();
    const { id } = (await create(valid)).json();
    await receive(id, 2.5);
    const res = await patch(id, { name: "  Rye flour " });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id, name: "Rye flour", article: "fl-1", unit: "kg", stockLevel: 2.5 });
    expect((await get(id)).json().name).toBe("Rye flour");
  });

  it("changes the Unit of measure while the Product has no Movement", async () => {
    const { create, patch, get } = await setup();
    const { id } = (await create(valid)).json();
    const res = await patch(id, { unit: " g " });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ unit: "g", name: "Flour" });
    expect((await get(id)).json().unit).toBe("g");
  });

  it("changes name and Unit of measure together", async () => {
    const { create, patch } = await setup();
    const { id } = (await create(valid)).json();
    expect((await patch(id, { name: "Sugar", unit: "pcs" })).json()).toMatchObject({
      name: "Sugar",
      unit: "pcs",
    });
  });

  it("returns 409 for a new Unit of measure after the first Movement and changes nothing", async () => {
    const { create, patch, receive, get } = await setup();
    const { id } = (await create(valid)).json();
    await receive(id);
    const res = await patch(id, { name: "Sugar", unit: "g" });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: expect.any(String) });
    expect((await get(id)).json()).toMatchObject({ name: "Flour", unit: "kg" });
  });

  it("still changes the name after the first Movement", async () => {
    const { create, patch, receive } = await setup();
    const { id } = (await create(valid)).json();
    await receive(id);
    expect((await patch(id, { name: "Sugar" })).statusCode).toBe(200);
  });

  it("applies the creation rules to name and Unit of measure", async () => {
    const { create, patch } = await setup();
    const { id } = (await create(valid)).json();
    for (const bad of [
      { name: "   " },
      { name: 5 },
      { name: null },
      { name: "n".repeat(201) },
      { unit: "" },
      { unit: 5 },
      { unit: "x".repeat(21) },
    ]) {
      expect((await patch(id, bad)).statusCode).toBe(400);
    }
    expect((await patch(id, { name: "n".repeat(200), unit: "x".repeat(20) })).statusCode).toBe(200);
  });

  it("returns 400 for an Article, even the same one, and does not change it", async () => {
    const { create, patch, get } = await setup();
    const { id } = (await create(valid)).json();
    expect((await patch(id, { article: "NEW-1" })).statusCode).toBe(400);
    expect((await patch(id, { name: "Sugar", article: "fl-1" })).statusCode).toBe(400);
    expect((await get(id)).json()).toMatchObject({ article: "fl-1", name: "Flour" });
  });

  it("returns 400 for a body with no changeable field or a body that is not an object", async () => {
    const { app, auth, create, patch } = await setup();
    const { id } = (await create(valid)).json();
    expect((await patch(id, {})).statusCode).toBe(400);
    expect((await patch(id, { id: 99 })).statusCode).toBe(400);
    expect((await patch(id, [])).statusCode).toBe(400);
    const text = await app.inject({
      method: "PATCH",
      url: `/products/${id}`,
      payload: JSON.stringify("text"),
      headers: { ...auth, "content-type": "application/json" },
    });
    expect(text.statusCode).toBe(400);
  });

  it("returns 404 for an unknown or malformed id", async () => {
    const { patch } = await setup();
    expect((await patch(999, { name: "x" })).statusCode).toBe(404);
    expect((await patch("abc", { name: "x" })).statusCode).toBe(404);
  });

  it("returns 401 without a valid Session", async () => {
    const { create, patch } = await setup();
    const { id } = (await create(valid)).json();
    expect((await patch(id, { name: "x" }, false)).statusCode).toBe(401);
  });
});

describe("Product routes surface", () => {
  it("has no route to delete a Product and adds no public route", async () => {
    const { app, create, auth } = await setup();
    const { id } = (await create(valid)).json();
    const del = await app.inject({ method: "DELETE", url: `/products/${id}`, headers: auth });
    expect(del.statusCode).toBe(404);
    expect((await app.inject({ method: "PUT", url: `/products/${id}`, headers: auth })).statusCode).toBe(404);
    expect([...app.publicRoutes].sort()).toEqual(["GET /health", "POST /auth/login"]);
  });
});

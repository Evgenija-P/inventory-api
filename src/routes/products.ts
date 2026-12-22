import type { FastifyInstance } from "fastify";
import type { DbHandle } from "../db/client.js";
import {
  ArticleTakenError,
  createProduct,
  findProduct,
  InvalidProductError,
  listProducts,
  UnitLockedError,
  updateProduct,
} from "../products.js";

export function registerProductRoutes(app: FastifyInstance, handle: DbHandle) {
  app.post("/products", async (request, reply) => {
    const body = (request.body ?? {}) as { name?: unknown; article?: unknown; unit?: unknown };
    try {
      return reply.code(201).send(createProduct(handle, body));
    } catch (err) {
      if (err instanceof InvalidProductError) return reply.code(400).send({ error: err.message });
      if (err instanceof ArticleTakenError) return reply.code(409).send({ error: err.message });
      throw err;
    }
  });

  app.get("/products", async () => listProducts(handle));

  app.patch("/products/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const numeric = /^\d+$/.test(id) ? Number(id) : NaN;
    try {
      const product = Number.isSafeInteger(numeric) ? updateProduct(handle, numeric, request.body) : undefined;
      if (!product) return reply.code(404).send({ error: "Product not found" });
      return product;
    } catch (err) {
      if (err instanceof InvalidProductError) return reply.code(400).send({ error: err.message });
      if (err instanceof UnitLockedError) return reply.code(409).send({ error: err.message });
      throw err;
    }
  });

  app.get("/products/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const numeric = /^\d+$/.test(id) ? Number(id) : NaN;
    const product = Number.isSafeInteger(numeric) ? findProduct(handle, numeric) : undefined;
    if (!product) return reply.code(404).send({ error: "Product not found" });
    return product;
  });
}

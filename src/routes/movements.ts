import type { FastifyInstance } from "fastify";
import type { DbHandle } from "../db/client.js";
import { InvalidMovementError, ProductNotFoundError, recordReceipt } from "../movements.js";

export function registerMovementRoutes(app: FastifyInstance, handle: DbHandle, now: () => number) {
  app.post("/products/:id/receipts", async (request, reply) => {
    const { id } = request.params as { id: string };
    const numeric = /^\d+$/.test(id) ? Number(id) : NaN;
    const body = (request.body ?? {}) as { quantity?: unknown; note?: unknown };
    try {
      if (!Number.isSafeInteger(numeric)) throw new ProductNotFoundError();
      // The Recorder always comes from the Session. Any recorder in the body is ignored.
      return reply.code(201).send(recordReceipt(handle, numeric, request.employee!, body, now()));
    } catch (err) {
      if (err instanceof ProductNotFoundError) return reply.code(404).send({ error: err.message });
      if (err instanceof InvalidMovementError) return reply.code(400).send({ error: err.message });
      throw err;
    }
  });
}

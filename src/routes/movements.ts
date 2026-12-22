import type { FastifyInstance } from "fastify";
import type { DbHandle } from "../db/client.js";
import {
  InsufficientStockError,
  InvalidMovementError,
  listMovements,
  ProductNotFoundError,
  recordReceipt,
  recordWriteOff,
} from "../movements.js";

type RecordFn = typeof recordReceipt;

export function registerMovementRoutes(app: FastifyInstance, handle: DbHandle, now: () => number) {
  registerRecordRoute(app, handle, now, "receipts", recordReceipt);
  registerRecordRoute(app, handle, now, "write-offs", recordWriteOff);

  app.get("/products/:id/movements", async (request, reply) => {
    const { id } = request.params as { id: string };
    const numeric = /^\d+$/.test(id) ? Number(id) : NaN;
    try {
      if (!Number.isSafeInteger(numeric)) throw new ProductNotFoundError();
      return listMovements(handle, numeric, request.query as { limit?: unknown; offset?: unknown });
    } catch (err) {
      if (err instanceof ProductNotFoundError) return reply.code(404).send({ error: err.message });
      if (err instanceof InvalidMovementError) return reply.code(400).send({ error: err.message });
      throw err;
    }
  });
}

function registerRecordRoute(
  app: FastifyInstance,
  handle: DbHandle,
  now: () => number,
  path: string,
  record: RecordFn,
) {
  app.post(`/products/:id/${path}`, async (request, reply) => {
    const { id } = request.params as { id: string };
    const numeric = /^\d+$/.test(id) ? Number(id) : NaN;
    const body = (request.body ?? {}) as { quantity?: unknown; note?: unknown };
    try {
      if (!Number.isSafeInteger(numeric)) throw new ProductNotFoundError();
      // The Recorder always comes from the Session. Any recorder in the body is ignored.
      return reply.code(201).send(record(handle, numeric, request.employee!, body, now()));
    } catch (err) {
      if (err instanceof ProductNotFoundError) return reply.code(404).send({ error: err.message });
      if (err instanceof InvalidMovementError) return reply.code(400).send({ error: err.message });
      if (err instanceof InsufficientStockError) {
        return reply.code(409).send({ error: err.message, stockLevel: err.stockLevel });
      }
      throw err;
    }
  });
}

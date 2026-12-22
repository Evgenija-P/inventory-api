import type { FastifyInstance } from "fastify";
import type { DbHandle } from "../db/client.js";

export function registerHealthRoute(app: FastifyInstance, { sqlite }: DbHandle) {
  app.get("/health", async (_request, reply) => {
    try {
      sqlite.prepare("SELECT 1").get();
      return { status: "ok" };
    } catch {
      return reply.code(503).send({ status: "error" });
    }
  });
}

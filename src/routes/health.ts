import type { FastifyInstance } from "fastify";
import type { DbHandle } from "../db/client.js";

export function registerHealthRoute(app: FastifyInstance, { sqlite }: DbHandle) {
  app.get("/health", { config: { public: true } }, async (request, reply) => {
    try {
      sqlite.prepare("SELECT 1").get();
      return { status: "ok" };
    } catch (err) {
      request.log.error(err, "health check: database unavailable");
      return reply.code(503).send({ status: "error" });
    }
  });
}

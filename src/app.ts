import Fastify from "fastify";
import type { DbHandle } from "./db/client.js";
import { registerHealthRoute } from "./routes/health.js";

export function buildApp(handle: DbHandle) {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });
  registerHealthRoute(app, handle);
  return app;
}

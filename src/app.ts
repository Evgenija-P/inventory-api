import Fastify from "fastify";
import { registerAuthHook } from "./auth/hook.js";
import type { DbHandle } from "./db/client.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerHealthRoute } from "./routes/health.js";

export interface AppOptions {
  /** Clock, replaced in tests. */
  now?: () => number;
}

export function buildApp(handle: DbHandle, { now = Date.now }: AppOptions = {}) {
  const app = Fastify({
    logger:
      process.env.NODE_ENV !== "test"
        ? { redact: ["req.headers.authorization"] }
        : false,
  });
  registerAuthHook(app, handle, now);
  registerHealthRoute(app, handle);
  registerAuthRoutes(app, handle, now);
  return app;
}

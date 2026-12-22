import Fastify from "fastify";
import { DEFAULT_SESSION_LIMITS, type SessionLimits } from "./auth/sessions.js";
import { registerAuthHook } from "./auth/hook.js";
import type { DbHandle } from "./db/client.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerEmployeeRoutes } from "./routes/employees.js";
import { registerHealthRoute } from "./routes/health.js";
import { registerMovementRoutes } from "./routes/movements.js";
import { registerProductRoutes } from "./routes/products.js";

export interface AppOptions {
  /** Clock, replaced in tests. */
  now?: () => number;
  /** Session idle and absolute limits. Defaults: 12 hours and 7 days. */
  session?: SessionLimits;
}

export function buildApp(handle: DbHandle, { now = Date.now, session = DEFAULT_SESSION_LIMITS }: AppOptions = {}) {
  const app = Fastify({
    logger:
      process.env.NODE_ENV !== "test"
        ? { redact: ["req.headers.authorization"] }
        : false,
  });
  registerAuthHook(app, handle, now, session);
  registerHealthRoute(app, handle);
  registerAuthRoutes(app, handle, now, session);
  registerEmployeeRoutes(app, handle);
  registerProductRoutes(app, handle);
  registerMovementRoutes(app, handle, now);
  return app;
}

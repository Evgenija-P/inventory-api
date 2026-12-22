import type { FastifyInstance } from "fastify";
import type { DbHandle } from "../db/client.js";
import { findEmployeeByToken, type SessionLimits } from "./sessions.js";

declare module "fastify" {
  interface FastifyContextConfig {
    public?: boolean;
  }
  interface FastifyInstance {
    /** "METHOD url" of every route marked public. Lets a test list the open surface. */
    publicRoutes: string[];
  }
  interface FastifyRequest {
    employee?: { id: number; username: string };
    /** The bearer token of the current Session. Set only on protected routes. */
    sessionToken?: string;
  }
}

// Default-closed: every route needs a valid Session unless it sets `config: { public: true }`.
export function registerAuthHook(
  app: FastifyInstance,
  handle: DbHandle,
  now: () => number,
  limits: SessionLimits,
) {
  const publicRoutes: string[] = [];
  app.decorate("publicRoutes", publicRoutes);
  app.addHook("onRoute", (route) => {
    if (route.config?.public !== true) return;
    for (const method of [route.method].flat()) {
      if (method !== "HEAD") publicRoutes.push(`${method} ${route.url}`);
    }
  });
  app.addHook("onRequest", async (request, reply) => {
    if (request.routeOptions.config.public === true) return;
    const match = /^Bearer (\S+)$/.exec(request.headers.authorization ?? "");
    const employee = match ? findEmployeeByToken(handle, match[1]!, now(), limits) : undefined;
    if (!employee) {
      return reply.code(401).header("WWW-Authenticate", "Bearer").send({ error: "Unauthorized" });
    }
    request.employee = employee;
    request.sessionToken = match![1];
  });
}

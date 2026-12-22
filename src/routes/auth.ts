import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { dummyHash, verifyPassword } from "../auth/password.js";
import { createSession, endSession, type SessionLimits } from "../auth/sessions.js";
import { createLoginThrottle } from "../auth/throttle.js";
import type { DbHandle } from "../db/client.js";
import { employees } from "../db/schema.js";
import { normalizeUsername } from "../employees.js";

const MAX_INPUT_LENGTH = 256;

export function registerAuthRoutes(
  app: FastifyInstance,
  handle: DbHandle,
  now: () => number,
  limits: SessionLimits,
) {
  const throttle = createLoginThrottle(now);

  app.post("/auth/login", { config: { public: true } }, async (request, reply) => {
    const body = request.body as { username?: unknown; password?: unknown } | null;
    if (typeof body?.username !== "string" || typeof body.password !== "string") {
      return reply.code(400).send({ error: "username and password are required" });
    }
    // Cheap guard so oversized input cannot make each attempt expensive.
    if (body.username.length > MAX_INPUT_LENGTH || body.password.length > MAX_INPUT_LENGTH) {
      return reply.code(400).send({ error: "username or password is too long" });
    }
    const username = normalizeUsername(body.username);
    // Checked before any password work, so a throttled pair never gets a login
    // and the answer is the same whether or not the Username exists.
    const retryAfter = throttle.retryAfterSeconds(request.ip, username);
    if (retryAfter !== null) {
      return reply
        .code(429)
        .header("Retry-After", String(retryAfter))
        .send({ error: "Too many failed login attempts. Try again later." });
    }
    // Count the attempt before the slow hash, so parallel requests cannot all
    // pass the check above. A successful login resets the counter below.
    throttle.recordAttempt(request.ip, username);
    const employee = handle.db
      .select()
      .from(employees)
      .where(eq(employees.username, username))
      .get();
    const ok = await verifyPassword(body.password, employee?.passwordHash ?? dummyHash);
    if (!employee || !ok) {
      return reply.code(401).send({ error: "Invalid username or password" });
    }
    throttle.reset(request.ip, username);
    const { token, expiresAt } = createSession(handle, employee.id, now(), limits);
    return { token, expiresAt: expiresAt.toISOString() };
  });

  app.post("/auth/logout", async (request, reply) => {
    endSession(handle, request.sessionToken!);
    return reply.code(204).send();
  });

  app.get("/auth/me", async (request) => request.employee!);
}

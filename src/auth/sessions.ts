import { createHash, randomBytes } from "node:crypto";
import { and, eq, or, sql } from "drizzle-orm";
import type { DbHandle } from "../db/client.js";
import { employees, sessions } from "../db/schema.js";

export interface SessionLimits {
  /** A Session ends after this long without requests. */
  idleMs: number;
  /** A Session ends this long after login, however active it is. */
  maxMs: number;
}

export const DEFAULT_SESSION_LIMITS: SessionLimits = {
  idleMs: 12 * 60 * 60 * 1000,
  maxMs: 7 * 24 * 60 * 60 * 1000,
};

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createSession(
  { db }: DbHandle,
  employeeId: number,
  now: number,
  limits: SessionLimits,
) {
  // Expired Sessions are removed here; there is no background job.
  db.delete(sessions)
    .where(
      or(
        sql`${now} - ${sessions.lastActivityAt} >= ${limits.idleMs}`,
        sql`${now} - ${sessions.createdAt} >= ${limits.maxMs}`,
      ),
    )
    .run();
  const token = randomBytes(32).toString("base64url");
  db.insert(sessions)
    .values({ tokenHash: hashToken(token), employeeId, createdAt: now, lastActivityAt: now })
    .run();
  return { token, expiresAt: new Date(now + Math.min(limits.idleMs, limits.maxMs)) };
}

export function endSession({ db }: DbHandle, token: string) {
  db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token))).run();
}

export function findEmployeeByToken(
  { db }: DbHandle,
  token: string,
  now: number,
  limits: SessionLimits,
) {
  const tokenHash = hashToken(token);
  const row = db
    .select({
      id: employees.id,
      username: employees.username,
      createdAt: sessions.createdAt,
      lastActivityAt: sessions.lastActivityAt,
    })
    .from(sessions)
    .innerJoin(employees, eq(sessions.employeeId, employees.id))
    .where(eq(sessions.tokenHash, tokenHash))
    .get();
  if (!row) return undefined;
  if (now - row.createdAt >= limits.maxMs || now - row.lastActivityAt >= limits.idleMs) {
    return undefined;
  }
  // Guard on the old value so a concurrent request cannot move the time backwards.
  db.update(sessions)
    .set({ lastActivityAt: now })
    .where(and(eq(sessions.tokenHash, tokenHash), sql`${sessions.lastActivityAt} < ${now}`))
    .run();
  return { id: row.id, username: row.username };
}

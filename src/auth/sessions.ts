import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { DbHandle } from "../db/client.js";
import { employees, sessions } from "../db/schema.js";

// Fixed until ticket 02 makes the limits configurable.
export const SESSION_MAX_MS = 7 * 24 * 60 * 60 * 1000;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createSession({ db }: DbHandle, employeeId: number, now: number) {
  const token = randomBytes(32).toString("base64url");
  db.insert(sessions)
    .values({ tokenHash: hashToken(token), employeeId, createdAt: now, lastActivityAt: now })
    .run();
  return { token, expiresAt: new Date(now + SESSION_MAX_MS) };
}

export function findEmployeeByToken({ db }: DbHandle, token: string, now: number) {
  const row = db
    .select({ id: employees.id, username: employees.username, createdAt: sessions.createdAt })
    .from(sessions)
    .innerJoin(employees, eq(sessions.employeeId, employees.id))
    .where(eq(sessions.tokenHash, hashToken(token)))
    .get();
  if (!row || now - row.createdAt >= SESSION_MAX_MS) return undefined;
  return { id: row.id, username: row.username };
}

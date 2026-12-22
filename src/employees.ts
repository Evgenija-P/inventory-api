import { hashPassword } from "./auth/password.js";
import type { DbHandle } from "./db/client.js";
import { employees } from "./db/schema.js";

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

// The single path that creates an Employee (used by the CLI script and, later, POST /employees).
export async function createEmployee({ db }: DbHandle, username: string, password: string) {
  const normalized = normalizeUsername(username);
  if (!normalized) throw new Error("Username must not be empty");
  const passwordHash = await hashPassword(password);
  const [row] = db
    .insert(employees)
    .values({ username: normalized, passwordHash, createdAt: Date.now() })
    .returning({ id: employees.id, username: employees.username })
    .all();
  return row!;
}

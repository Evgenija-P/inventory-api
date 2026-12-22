import { hashPassword } from "./auth/password.js";
import type { DbHandle } from "./db/client.js";
import { employees } from "./db/schema.js";

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export class InvalidEmployeeError extends Error {}
export class UsernameTakenError extends Error {
  constructor() {
    super("That username is already taken.");
  }
}

// The single path that creates an Employee (used by the CLI script and POST /employees).
// It owns all validation, so both callers follow the same rules.
export async function createEmployee({ db }: DbHandle, username: unknown, password: unknown) {
  if (typeof username !== "string" || typeof password !== "string") {
    throw new InvalidEmployeeError("username and password must be strings");
  }
  const normalized = normalizeUsername(username);
  if (!normalized) throw new InvalidEmployeeError("Username must not be empty");
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new InvalidEmployeeError(
      `Password must be ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters long`,
    );
  }
  const passwordHash = await hashPassword(password);
  try {
    const [row] = db
      .insert(employees)
      .values({ username: normalized, passwordHash, createdAt: Date.now() })
      .returning({ id: employees.id, username: employees.username })
      .all();
    return row!;
  } catch (err) {
    if (err instanceof Error && /UNIQUE/.test(err.message)) throw new UsernameTakenError();
    throw err;
  }
}

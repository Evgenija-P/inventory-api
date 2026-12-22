import { count, desc, eq } from "drizzle-orm";
import type { DbHandle } from "./db/client.js";
import { employees, movements } from "./db/schema.js";
import { findProduct, stockThousandthsOf } from "./products.js";

export const MAX_NOTE_LENGTH = 200;
export const DEFAULT_HISTORY_LIMIT = 50;
export const MAX_HISTORY_LIMIT = 200;
const SCALE = 1000;

export class InvalidMovementError extends Error {}
export class InsufficientStockError extends Error {
  constructor(public readonly stockLevel: number) {
    super("Write-off is larger than the Stock level");
  }
}
export class ProductNotFoundError extends Error {
  constructor() {
    super("Product not found");
  }
}

// Quantities are stored as integer thousandths. This is the only place that converts them.
export function toThousandths(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new InvalidMovementError("quantity must be a number greater than zero");
  }
  // value * 1000 has binary noise (1.005 * 1000 = 1004.9999999999999), so round first.
  // The value has at most 3 decimal places only if the rounded count converts back to
  // exactly the same number. This also refuses values too large to hold 3 decimals.
  const scaled = Math.round(value * SCALE);
  if (scaled < 1 || scaled / SCALE !== value) {
    throw new InvalidMovementError("quantity must have at most 3 decimal places");
  }
  if (!Number.isSafeInteger(scaled)) {
    throw new InvalidMovementError("quantity is too large");
  }
  return scaled;
}

export function fromThousandths(value: number): number {
  return value / SCALE;
}

function optionalNote(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new InvalidMovementError("note must be a string");
  if ([...value].length > MAX_NOTE_LENGTH) {
    throw new InvalidMovementError(`note must be at most ${MAX_NOTE_LENGTH} characters long`);
  }
  return value;
}

// The single place that applies the Movement rules; routes only translate HTTP.
type MovementType = "receipt" | "write-off";
type Recorder = { id: number; username: string };
type MovementInput = { quantity?: unknown; note?: unknown };

function recordMovement(
  handle: DbHandle,
  type: MovementType,
  productId: number,
  recorder: Recorder,
  input: MovementInput,
  now: number,
) {
  if (!findProduct(handle, productId)) throw new ProductNotFoundError();
  const quantity = toThousandths(input.quantity);
  const note = optionalNote(input.note);
  const insert = () =>
    handle.db
      .insert(movements)
      .values({ productId, type, quantity, note, recorderId: recorder.id, recordedAt: now })
      .returning()
      .all();
  let row;
  if (type === "write-off") {
    // ADR 0003: the Stock level check and the insert are one transaction. IMMEDIATE takes
    // the write lock before the check, so no other writer can slip in between them.
    row = handle.sqlite
      .transaction(() => {
        const available = stockThousandthsOf(handle, productId);
        if (quantity > available) throw new InsufficientStockError(fromThousandths(available));
        return insert()[0];
      })
      .immediate();
  } else {
    row = insert()[0];
  }
  return {
    id: row!.id,
    type: row!.type,
    quantity: fromThousandths(row!.quantity),
    note: row!.note,
    recordedAt: new Date(row!.recordedAt).toISOString(),
    recorder: { id: recorder.id, username: recorder.username },
  };
}

export function recordReceipt(
  handle: DbHandle,
  productId: number,
  recorder: Recorder,
  input: MovementInput,
  now: number,
) {
  return recordMovement(handle, "receipt", productId, recorder, input, now);
}

export function recordWriteOff(
  handle: DbHandle,
  productId: number,
  recorder: Recorder,
  input: MovementInput,
  now: number,
) {
  return recordMovement(handle, "write-off", productId, recorder, input, now);
}

function pagingNumber(value: unknown, label: string, fallback: number, min: number, max: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw new InvalidMovementError(`${label} must be a whole number`);
  }
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    throw new InvalidMovementError(`${label} must be between ${min} and ${max}`);
  }
  return n;
}

// Movement history of one Product: newest first, paged. Query values arrive as raw strings.
export function listMovements(
  handle: DbHandle,
  productId: number,
  query: { limit?: unknown; offset?: unknown },
) {
  const limit = pagingNumber(query.limit, "limit", DEFAULT_HISTORY_LIMIT, 1, MAX_HISTORY_LIMIT);
  const offset = pagingNumber(query.offset, "offset", 0, 0, Number.MAX_SAFE_INTEGER);
  if (!findProduct(handle, productId)) throw new ProductNotFoundError();
  const { db } = handle;
  const rows = db
    .select({
      id: movements.id,
      type: movements.type,
      quantity: movements.quantity,
      note: movements.note,
      recordedAt: movements.recordedAt,
      recorderId: employees.id,
      recorderUsername: employees.username,
    })
    .from(movements)
    .innerJoin(employees, eq(employees.id, movements.recorderId))
    .where(eq(movements.productId, productId))
    .orderBy(desc(movements.recordedAt), desc(movements.id))
    .limit(limit)
    .offset(offset)
    .all();
  const total =
    db.select({ n: count() }).from(movements).where(eq(movements.productId, productId)).get()?.n ?? 0;
  return {
    items: rows.map((r) => ({
      id: r.id,
      type: r.type,
      quantity: fromThousandths(r.quantity),
      note: r.note,
      recordedAt: new Date(r.recordedAt).toISOString(),
      recorder: { id: r.recorderId, username: r.recorderUsername },
    })),
    total,
    limit,
    offset,
  };
}

import type { DbHandle } from "./db/client.js";
import { movements } from "./db/schema.js";
import { findProduct } from "./products.js";

export const MAX_NOTE_LENGTH = 200;
const SCALE = 1000;

export class InvalidMovementError extends Error {}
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
export function recordReceipt(
  handle: DbHandle,
  productId: number,
  recorder: { id: number; username: string },
  input: { quantity?: unknown; note?: unknown },
  now: number,
) {
  if (!findProduct(handle, productId)) throw new ProductNotFoundError();
  const quantity = toThousandths(input.quantity);
  const note = optionalNote(input.note);
  const [row] = handle.db
    .insert(movements)
    .values({ productId, type: "receipt", quantity, note, recorderId: recorder.id, recordedAt: now })
    .returning()
    .all();
  return {
    id: row!.id,
    type: row!.type,
    quantity: fromThousandths(row!.quantity),
    note: row!.note,
    recordedAt: new Date(row!.recordedAt).toISOString(),
    recorder: { id: recorder.id, username: recorder.username },
  };
}

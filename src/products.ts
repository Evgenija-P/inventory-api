import { eq, sql } from "drizzle-orm";
import type { DbHandle } from "./db/client.js";
import { movements, products } from "./db/schema.js";

export const MAX_UNIT_LENGTH = 20;
export const MAX_NAME_LENGTH = 200;
export const MAX_ARTICLE_LENGTH = 200;

export function normalizeArticle(article: string): string {
  return article.trim().toLowerCase();
}

export class InvalidProductError extends Error {}
export class ArticleTakenError extends Error {
  constructor() {
    super("That article is already used.");
  }
}

// Stock level is never stored (ADR 0003): receipts minus write-offs, in thousandths.
export function stockThousandthsOf({ db }: DbHandle, productId: number): number {
  const row = db
    .select({
      total: sql<number>`coalesce(sum(case ${movements.type} when 'receipt' then ${movements.quantity} else -${movements.quantity} end), 0)`,
    })
    .from(movements)
    .where(eq(movements.productId, productId))
    .get();
  return Number(row?.total ?? 0);
}

function stockLevelOf(handle: DbHandle, productId: number): number {
  return stockThousandthsOf(handle, productId) / 1000;
}

function withStockLevel(
  handle: DbHandle,
  row: { id: number; name: string; article: string; unit: string },
) {
  return {
    id: row.id,
    name: row.name,
    article: row.article,
    unit: row.unit,
    stockLevel: stockLevelOf(handle, row.id),
  };
}

function requiredText(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string") throw new InvalidProductError(`${label} must be a string`);
  const trimmed = value.trim();
  if (!trimmed) throw new InvalidProductError(`${label} must not be empty`);
  if ([...trimmed].length > maxLength) {
    throw new InvalidProductError(`${label} must be at most ${maxLength} characters long`);
  }
  return trimmed;
}

// The single place that applies the Product rules; routes only translate HTTP.
export function createProduct(handle: DbHandle, input: { name?: unknown; article?: unknown; unit?: unknown }) {
  const name = requiredText(input.name, "name", MAX_NAME_LENGTH);
  const article = normalizeArticle(requiredText(input.article, "article", MAX_ARTICLE_LENGTH));
  const unit = requiredText(input.unit, "unit", MAX_UNIT_LENGTH);
  try {
    const [row] = handle.db
      .insert(products)
      .values({ name, article, unit, createdAt: Date.now() })
      .returning()
      .all();
    return withStockLevel(handle, row!);
  } catch (err) {
    if (err instanceof Error && /UNIQUE/.test(err.message)) throw new ArticleTakenError();
    throw err;
  }
}

const nameCollator = new Intl.Collator("uk");

// All Products with their Stock levels in one query, sorted by name (letter case ignored).
export function listProducts({ db }: DbHandle) {
  const rows = db
    .select({
      id: products.id,
      name: products.name,
      article: products.article,
      unit: products.unit,
      total: sql<number>`coalesce(sum(case ${movements.type} when 'receipt' then ${movements.quantity} when 'write-off' then -${movements.quantity} end), 0)`,
    })
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id)
    .all();
  return rows
    .map(({ total, ...row }) => ({ ...row, stockLevel: Number(total) / 1000 }))
    .sort((a, b) => nameCollator.compare(a.name, b.name) || a.id - b.id);
}

export class UnitLockedError extends Error {
  constructor() {
    super("The Unit of measure cannot change after the first Movement.");
  }
}

// Only name and unit can change. The Article never changes (GLOSSARY.md).
// Returns undefined for an unknown Product.
export function updateProduct(handle: DbHandle, id: number, input: unknown) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new InvalidProductError("body must be a JSON object");
  }
  const body = input as { name?: unknown; unit?: unknown; article?: unknown };
  if ("article" in body) throw new InvalidProductError("article cannot be changed");
  if (!("name" in body) && !("unit" in body)) {
    throw new InvalidProductError("body must contain name or unit");
  }
  const changes: { name?: string; unit?: string } = {};
  if ("name" in body) changes.name = requiredText(body.name, "name", MAX_NAME_LENGTH);
  if ("unit" in body) changes.unit = requiredText(body.unit, "unit", MAX_UNIT_LENGTH);

  // IMMEDIATE takes the write lock first, so no Movement can be recorded between the
  // "has no Movement" check and the update.
  return handle.sqlite
    .transaction(() => {
      if (!findProduct(handle, id)) return undefined;
      if (changes.unit !== undefined) {
        const hasMovement = handle.db
          .select({ id: movements.id })
          .from(movements)
          .where(eq(movements.productId, id))
          .limit(1)
          .get();
        if (hasMovement) throw new UnitLockedError();
      }
      handle.db.update(products).set(changes).where(eq(products.id, id)).run();
      return findProduct(handle, id);
    })
    .immediate();
}

export function findProduct(handle: DbHandle, id: number) {
  const row = handle.db.select().from(products).where(eq(products.id, id)).get();
  return row ? withStockLevel(handle, row) : undefined;
}

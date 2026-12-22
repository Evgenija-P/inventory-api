import { eq } from "drizzle-orm";
import type { DbHandle } from "./db/client.js";
import { products } from "./db/schema.js";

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

// Stock level is derived from Movements (ADR 0003). No Movement exists yet, so it is zero.
function withStockLevel(row: { id: number; name: string; article: string; unit: string }) {
  return { id: row.id, name: row.name, article: row.article, unit: row.unit, stockLevel: 0 };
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
export function createProduct({ db }: DbHandle, input: { name?: unknown; article?: unknown; unit?: unknown }) {
  const name = requiredText(input.name, "name", MAX_NAME_LENGTH);
  const article = normalizeArticle(requiredText(input.article, "article", MAX_ARTICLE_LENGTH));
  const unit = requiredText(input.unit, "unit", MAX_UNIT_LENGTH);
  try {
    const [row] = db
      .insert(products)
      .values({ name, article, unit, createdAt: Date.now() })
      .returning()
      .all();
    return withStockLevel(row!);
  } catch (err) {
    if (err instanceof Error && /UNIQUE/.test(err.message)) throw new ArticleTakenError();
    throw err;
  }
}

export function findProduct({ db }: DbHandle, id: number) {
  const row = db.select().from(products).where(eq(products.id, id)).get();
  return row ? withStockLevel(row) : undefined;
}

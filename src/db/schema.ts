import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const employees = sqliteTable("employees", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Stored in normalized (lower-case) form, so uniqueness ignores letter case.
  username: text("username").notNull().unique(),
  // "<salt hex>:<scrypt hash hex>"
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // SHA-256 of the token. The raw token is never stored.
  tokenHash: text("token_hash").notNull().unique(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id),
  createdAt: integer("created_at").notNull(),
  lastActivityAt: integer("last_activity_at").notNull(),
});

export const products = sqliteTable("products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  // Stored in normalized (lower-case) form, so uniqueness ignores letter case.
  article: text("article").notNull().unique(),
  unit: text("unit").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const movements = sqliteTable(
  "movements",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    type: text("type", { enum: ["receipt", "write-off"] }).notNull(),
    // Integer count of thousandths. Converted to a decimal number at the API border only.
    quantity: integer("quantity").notNull(),
    note: text("note"),
    recorderId: integer("recorder_id")
      .notNull()
      .references(() => employees.id),
    recordedAt: integer("recorded_at").notNull(),
  },
  (t) => [
    check("movements_quantity_positive", sql`${t.quantity} > 0`),
    check("movements_type_allowed", sql`${t.type} IN ('receipt', 'write-off')`),
    index("movements_product_idx").on(t.productId),
  ],
);

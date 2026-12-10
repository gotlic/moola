import { relations } from "drizzle-orm";
import {
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export * from "./auth-schema";

export const categoryKind = pgEnum("category_kind", ["expense", "income"]);

// Chaque catégorie appartient à un utilisateur : toutes les requêtes filtrent sur userId.
export const category = pgTable(
  "category",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    icon: text("icon").notNull(),
    color: text("color").notNull(),
    kind: categoryKind("kind").notNull().default("expense"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [uniqueIndex("category_user_name_idx").on(t.userId, t.name)],
);

export const categoryRelations = relations(category, ({ one }) => ({
  user: one(user, { fields: [category.userId], references: [user.id] }),
}));

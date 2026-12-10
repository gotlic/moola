import { relations } from "drizzle-orm";
import {
  bigint,
  date,
  index,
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

// ---------- Banques, comptes et lignes ----------

export const connectionStatus = pgEnum("connection_status", ["pending", "active", "expired", "error"]);

// Une autorisation donnée par l'utilisateur à sa banque via un agrégateur.
export const bankConnection = pgTable(
  "bank_connection",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    bankName: text("bank_name").notNull(),
    bankCountry: text("bank_country").notNull(),
    // Jeton anti-CSRF du parcours d'autorisation, effacé une fois la connexion établie.
    authState: text("auth_state").unique(),
    sessionId: text("session_id"),
    validUntil: timestamp("valid_until"),
    status: connectionStatus("status").notNull().default("pending"),
    lastSyncAt: timestamp("last_sync_at"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("bank_connection_user_idx").on(t.userId)],
);

export const bankAccount = pgTable(
  "bank_account",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    // null = compte alimenté uniquement par import CSV
    connectionId: uuid("connection_id").references(() => bankConnection.id, { onDelete: "set null" }),
    externalId: text("external_id"),
    name: text("name").notNull(),
    bankName: text("bank_name").notNull(),
    iban: text("iban"),
    currency: text("currency").notNull().default("EUR"),
    balanceCents: bigint("balance_cents", { mode: "number" }),
    balanceAt: timestamp("balance_at"),
    icon: text("icon").notNull().default("🏦"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("bank_account_user_idx").on(t.userId),
    uniqueIndex("bank_account_external_idx").on(t.userId, t.externalId),
  ],
);

export const transactionSource = pgEnum("transaction_source", ["bank", "csv"]);

export const transaction = pgTable(
  "transaction",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").notNull().references(() => bankAccount.id, { onDelete: "cascade" }),
    // Clé de dédoublonnage, unique par compte (référence banque ou empreinte du contenu).
    dedupKey: text("dedup_key").notNull(),
    bookingDate: date("booking_date").notNull(),
    // Montant signé en centimes : négatif = dépense.
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("EUR"),
    rawLabel: text("raw_label").notNull(),
    counterparty: text("counterparty"),
    categoryId: uuid("category_id").references(() => category.id, { onDelete: "set null" }),
    source: transactionSource("source").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("transaction_dedup_idx").on(t.accountId, t.dedupKey),
    index("transaction_user_date_idx").on(t.userId, t.bookingDate),
  ],
);

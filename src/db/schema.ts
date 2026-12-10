import { relations } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export * from "./auth-schema";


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
    // Logo officiel de la banque (URL https fournie par l'agrégateur).
    logo: text("logo"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("bank_account_user_idx").on(t.userId),
    uniqueIndex("bank_account_external_idx").on(t.userId, t.externalId),
  ],
);

// Tiers : à qui on paie (ou qui nous paie). Créés automatiquement à l'import.
export const payee = pgTable(
  "payee",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // Clé de rapprochement (majuscules, sans accents) : un seul tiers par nom.
    normName: text("norm_name").notNull(),
    icon: text("icon"),
    // Catégorie apprise : les prochaines lignes de ce tiers y vont toutes seules.
    defaultCategoryId: uuid("default_category_id").references(() => category.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("payee_user_norm_idx").on(t.userId, t.normName)],
);

// Anciens noms d'un tiers renommé : les prochaines lignes « PAIEMENT PSC LILLE JMFE »
// arrivent directement sous « Carrefour Moselle ».
export const payeeAlias = pgTable(
  "payee_alias",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    payeeId: uuid("payee_id").notNull().references(() => payee.id, { onDelete: "cascade" }),
    normName: text("norm_name").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("payee_alias_user_norm_idx").on(t.userId, t.normName)],
);

export const categorySource = pgEnum("category_source", ["manual", "rule", "payee"]);

// Alerte sur une ligne : posée à la main (« inexpliquée ») ou détectée automatiquement.
export const alertReason = pgEnum("alert_reason", ["manual", "duplicate", "unusual", "new_large"]);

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
    categorySource: categorySource("category_source"),
    payeeId: uuid("payee_id").references(() => payee.id, { onDelete: "set null" }),
    alertReason: alertReason("alert_reason"),
    alertNote: text("alert_note"),
    // Alerte levée par l'utilisateur : la détection automatique ne la reposera pas.
    alertDismissed: boolean("alert_dismissed").notNull().default(false),
    // Rappel posé par l'utilisateur (ex. « commission à faire annuler »), avec une échéance facultative.
    // Précision libre de l'utilisateur : ce qu'était la dépense (« chargeur iPhone », « cadeau Léa »).
    memo: text("memo"),
    // « Plus tard » dans le tri : la ligne repasse en fin de file, même après être revenu.
    sortSkippedAt: timestamp("sort_skipped_at"),
    reminderNote: text("reminder_note"),
    reminderDue: date("reminder_due"),
    reminderDoneAt: timestamp("reminder_done_at"),
    // Ligne qui a soldé le rappel automatiquement (ex. le remboursement de la commission).
    reminderResolvedBy: uuid("reminder_resolved_by"),
    source: transactionSource("source").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("transaction_dedup_idx").on(t.accountId, t.dedupKey),
    index("transaction_user_date_idx").on(t.userId, t.bookingDate),
  ],
);

// Règles « si … alors … » définies par l'utilisateur.
export const rule = pgTable(
  "rule",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    conditions: jsonb("conditions").$type<{ field: "label" | "payee" | "amount"; op: "contains" | "equals" | "starts_with" | "lt" | "gt"; value: string }[]>().notNull(),
    categoryId: uuid("category_id").references(() => category.id, { onDelete: "cascade" }),
    payeeId: uuid("payee_id").references(() => payee.id, { onDelete: "set null" }),
    priority: integer("priority").notNull().default(0),
    hits: integer("hits").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("rule_user_idx").on(t.userId)],
);

// Préférences de l'utilisateur, valables pour tous ses comptes.
export const userPref = pgTable("user_pref", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  // Moola ignore (et efface) toutes les lignes antérieures à cette date.
  historyStart: date("history_start"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

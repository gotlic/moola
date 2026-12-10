import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq, ilike, isNotNull, isNull, max, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { bankAccount, bankConnection, category, payee, transaction } from "@/db/schema";
import type { Bank, BankProvider, ProviderAccount } from "@/lib/banking/types";
import { normalize } from "@/lib/brain/clean";
import { detectAlerts } from "./alerts";
import { autoResolveReminders } from "./reminders";
import { enrichUser, isRenamedPayee } from "./brain";
import { deleteOrphanPayees, getHistoryStart } from "./history";

// Toutes les fonctions exigent le userId du propriétaire : aucune donnée ne fuit entre utilisateurs.

export type IncomingLine = {
  bookingDate: string;
  amountCents: number;
  rawLabel: string;
  currency?: string;
  counterparty?: string;
  externalRef?: string;
};

const normLabel = (s: string) => s.toUpperCase().replace(/\s+/g, " ").trim();

/**
 * Clé de dédoublonnage stable : la référence de la banque si elle existe, sinon une empreinte
 * du contenu + son rang (deux cafés identiques le même jour restent deux lignes).
 */
export function dedupKeys(lines: IncomingLine[]): string[] {
  const seen = new Map<string, number>();
  return lines.map((l) => {
    if (l.externalRef) return `ref:${l.externalRef}`;
    const base = createHash("sha256").update(`${l.bookingDate}|${l.amountCents}|${normLabel(l.rawLabel)}`).digest("hex").slice(0, 32);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `h:${base}#${n}`;
  });
}

export async function insertLines(userId: string, accountId: string, lines: IncomingLine[], source: "bank" | "csv") {
  // Les lignes antérieures à la date de départ choisie par l'utilisateur sont ignorées.
  const start = await getHistoryStart(userId);
  if (start) lines = lines.filter((l) => l.bookingDate >= start);
  if (lines.length === 0) return 0;
  const keys = dedupKeys(lines);
  const insertedIds: string[] = [];
  for (let i = 0; i < lines.length; i += 500) {
    const chunk = lines.slice(i, i + 500).map((l, j) => ({
      userId,
      accountId,
      dedupKey: keys[i + j],
      bookingDate: l.bookingDate,
      amountCents: l.amountCents,
      currency: l.currency ?? "EUR",
      rawLabel: l.rawLabel,
      counterparty: l.counterparty,
      source,
    }));
    const res = await db.insert(transaction).values(chunk).onConflictDoNothing().returning({ id: transaction.id });
    insertedIds.push(...res.map((r) => r.id));
  }
  if (insertedIds.length > 0) {
    await enrichUser(userId);
    await detectAlerts(userId, insertedIds);
    await autoResolveReminders(userId, insertedIds);
  }
  return insertedIds.length;
}

export async function getOwnedAccount(userId: string, accountId: string) {
  const [acc] = await db
    .select()
    .from(bankAccount)
    .where(and(eq(bankAccount.id, accountId), eq(bankAccount.userId, userId)));
  return acc ?? null;
}

export async function createManualAccount(userId: string, name: string, bankName: string, icon: string) {
  const [acc] = await db.insert(bankAccount).values({ userId, name, bankName, icon }).returning({ id: bankAccount.id });
  return acc.id;
}

export async function listAccounts(userId: string) {
  const counts = db
    .select({ accountId: transaction.accountId, n: sql<number>`count(*)::int`.as("n"), last: max(transaction.bookingDate).as("last") })
    .from(transaction)
    .where(eq(transaction.userId, userId))
    .groupBy(transaction.accountId)
    .as("counts");
  return db
    .select({
      id: bankAccount.id,
      name: bankAccount.name,
      bankName: bankAccount.bankName,
      iban: bankAccount.iban,
      icon: bankAccount.icon,
      logo: bankAccount.logo,
      balanceCents: bankAccount.balanceCents,
      balanceAt: bankAccount.balanceAt,
      connectionId: bankAccount.connectionId,
      connectionStatus: bankConnection.status,
      validUntil: bankConnection.validUntil,
      lastSyncAt: bankConnection.lastSyncAt,
      lastError: bankConnection.lastError,
      lineCount: sql<number>`coalesce(${counts.n}, 0)`,
      lastLine: counts.last,
    })
    .from(bankAccount)
    .leftJoin(bankConnection, eq(bankConnection.id, bankAccount.connectionId))
    .leftJoin(counts, eq(counts.accountId, bankAccount.id))
    .where(eq(bankAccount.userId, userId))
    .orderBy(bankAccount.bankName, bankAccount.name);
}

export async function listTransactions(
  userId: string,
  opts: { limit?: number; accountId?: string | null; onlyAlerts?: boolean; onlyReminders?: boolean; search?: string } = {},
) {
  const { limit = 200, accountId, onlyAlerts, onlyReminders } = opts;
  const q = opts.search?.trim();
  // On échappe % et _ : la recherche est littérale, pas un motif SQL.
  const pattern = q ? `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
  return db
    .select({
      id: transaction.id,
      bookingDate: transaction.bookingDate,
      amountCents: transaction.amountCents,
      rawLabel: transaction.rawLabel,
      counterparty: transaction.counterparty,
      payeeName: payee.name,
      payeeIcon: payee.icon,
      categoryId: transaction.categoryId,
      categorySource: transaction.categorySource,
      alertReason: transaction.alertReason,
      alertNote: transaction.alertNote,
      memo: transaction.memo,
      reminderNote: transaction.reminderNote,
      reminderDue: transaction.reminderDue,
      reminderDoneAt: transaction.reminderDoneAt,
      accountId: transaction.accountId,
      accountName: bankAccount.name,
      accountIcon: bankAccount.icon,
      accountLogo: bankAccount.logo,
      categoryIcon: category.icon,
      categoryName: category.name,
      categoryColor: category.color,
    })
    .from(transaction)
    .innerJoin(bankAccount, eq(bankAccount.id, transaction.accountId))
    .leftJoin(category, eq(category.id, transaction.categoryId))
    .leftJoin(payee, eq(payee.id, transaction.payeeId))
    .where(
      and(
        eq(transaction.userId, userId),
        accountId ? eq(transaction.accountId, accountId) : undefined,
        onlyAlerts ? isNotNull(transaction.alertReason) : undefined,
        onlyReminders ? and(isNotNull(transaction.reminderNote), isNull(transaction.reminderDoneAt)) : undefined,
        pattern
          ? or(ilike(transaction.rawLabel, pattern), ilike(transaction.counterparty, pattern), ilike(payee.name, pattern), ilike(transaction.memo, pattern))
          : undefined,
      ),
    )
    .orderBy(
      ...(onlyReminders ? [sql`${transaction.reminderDue} asc nulls last`] : []),
      desc(transaction.bookingDate),
      desc(transaction.createdAt),
    )
    .limit(limit)
    .then((rows) => rows.map((r) => ({ ...r, payeeRenamed: isRenamedPayee(r.payeeName, r.rawLabel, r.counterparty) })));
}

// ---------- Connexions bancaires ----------

export async function createPendingConnection(userId: string, provider: string, bankName: string, country: string, state: string) {
  await db.insert(bankConnection).values({ userId, provider, bankName, bankCountry: country, authState: state });
}

export async function findPendingConnection(userId: string, state: string) {
  const [c] = await db
    .select()
    .from(bankConnection)
    .where(and(eq(bankConnection.userId, userId), eq(bankConnection.authState, state), eq(bankConnection.status, "pending")));
  return c ?? null;
}

export async function activateConnection(
  userId: string,
  connectionId: string,
  sessionId: string,
  validUntil: Date,
  bankName: string,
  accounts: ProviderAccount[],
) {
  await db.transaction(async (tx) => {
    await tx
      .update(bankConnection)
      .set({ sessionId, validUntil, status: "active", authState: null, lastError: null })
      .where(and(eq(bankConnection.id, connectionId), eq(bankConnection.userId, userId)));
    for (const a of accounts) {
      await tx
        .insert(bankAccount)
        .values({ userId, connectionId, externalId: a.externalId, name: a.name, bankName, iban: a.iban, currency: a.currency })
        .onConflictDoUpdate({
          target: [bankAccount.userId, bankAccount.externalId],
          set: { connectionId, name: a.name, iban: a.iban },
        });
    }
  });
}

// Noms usuels → nom chez l'agrégateur.
const BANK_ALIASES: Record<string, string> = { BOURSOBANK: "BOURSORAMA BANQUE", BOURSORAMA: "BOURSORAMA BANQUE", SUMERIA: "SUMERIA" };

/** Retrouve le logo officiel d'une banque dans la liste de l'agrégateur (https uniquement). */
export function findBankLogo(bankName: string, banks: Bank[]) {
  const n = normalize(bankName);
  const target = BANK_ALIASES[n] ?? n;
  const hit = banks.find((b) => normalize(b.name) === target) ?? banks.find((b) => normalize(b.name).startsWith(target));
  return hit?.logo?.startsWith("https://") ? hit.logo : null;
}

/** Complète le logo des comptes qui n'en ont pas encore. Renvoie le nombre de comptes mis à jour. */
export async function fillBankLogos(userId: string, banks: Bank[]) {
  if (banks.length === 0) return 0;
  const missing = await db
    .select({ id: bankAccount.id, bankName: bankAccount.bankName })
    .from(bankAccount)
    .where(and(eq(bankAccount.userId, userId), isNull(bankAccount.logo)));
  let n = 0;
  for (const a of missing) {
    const logo = findBankLogo(a.bankName, banks);
    if (!logo) continue;
    await db.update(bankAccount).set({ logo }).where(and(eq(bankAccount.id, a.id), eq(bankAccount.userId, userId)));
    n++;
  }
  return n;
}

export async function failConnection(userId: string, connectionId: string, error: string) {
  await db
    .update(bankConnection)
    .set({ status: "error", lastError: error.slice(0, 500), authState: null })
    .where(and(eq(bankConnection.id, connectionId), eq(bankConnection.userId, userId)));
}

const isoDaysAgo = (days: number) => new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);

/** Synchronise tous les comptes actifs de l'utilisateur. Renvoie le nombre de nouvelles lignes. */
export async function syncUser(userId: string, provider: BankProvider) {
  const conns = await db
    .select()
    .from(bankConnection)
    .where(and(eq(bankConnection.userId, userId), eq(bankConnection.status, "active"), eq(bankConnection.provider, provider.id)));
  let added = 0;
  for (const c of conns) {
    if (c.validUntil && c.validUntil < new Date()) {
      await db.update(bankConnection).set({ status: "expired" }).where(eq(bankConnection.id, c.id));
      continue;
    }
    try {
      const accounts = await db.select().from(bankAccount).where(and(eq(bankAccount.connectionId, c.id), eq(bankAccount.userId, userId)));
      for (const a of accounts) {
        if (!a.externalId) continue;
        const [{ last }] = await db.select({ last: max(transaction.bookingDate) }).from(transaction).where(eq(transaction.accountId, a.id));
        // Première synchro : on tente 2 ans d'historique, sinon 90 jours (limite fréquente des banques).
        // Ensuite : on repart 10 jours avant la dernière ligne connue pour rattraper les retards de comptabilisation.
        const start = await getHistoryStart(userId);
        let lines;
        if (!last && start) {
          lines = await provider.getTransactions(a.externalId, start);
        } else if (last) {
          lines = await provider.getTransactions(a.externalId, new Date(new Date(last).getTime() - 10 * 86400_000).toISOString().slice(0, 10));
        } else {
          try {
            lines = await provider.getTransactions(a.externalId, isoDaysAgo(730));
          } catch {
            lines = await provider.getTransactions(a.externalId, isoDaysAgo(89));
          }
        }
        added += await insertLines(userId, a.id, lines, "bank");
        const balance = await provider.getBalanceCents(a.externalId).catch(() => null);
        if (balance !== null) await db.update(bankAccount).set({ balanceCents: balance, balanceAt: new Date() }).where(eq(bankAccount.id, a.id));
      }
      await db.update(bankConnection).set({ lastSyncAt: new Date(), lastError: null }).where(eq(bankConnection.id, c.id));
    } catch (e) {
      await db.update(bankConnection).set({ lastError: (e as Error).message.slice(0, 500) }).where(eq(bankConnection.id, c.id));
    }
  }
  return added;
}

/** Supprime un compte et toutes ses lignes ; nettoie la connexion et les tiers devenus orphelins. */
export async function deleteAccount(userId: string, accountId: string) {
  const [acc] = await db
    .delete(bankAccount)
    .where(and(eq(bankAccount.id, accountId), eq(bankAccount.userId, userId)))
    .returning({ connectionId: bankAccount.connectionId });
  if (!acc) return false;
  if (acc.connectionId) {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(bankAccount).where(eq(bankAccount.connectionId, acc.connectionId));
    if (n === 0) await db.delete(bankConnection).where(and(eq(bankConnection.id, acc.connectionId), eq(bankConnection.userId, userId)));
  }
  await deleteOrphanPayees(userId);
  return true;
}

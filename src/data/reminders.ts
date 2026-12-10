import "server-only";
import { and, asc, count, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { transaction } from "@/db/schema";

// Rappels « 🔔 » sur une ligne : une chose à faire (faire annuler une commission, attendre un
// remboursement…). Cloisonnés par userId comme le reste.

const openReminder = and(isNotNull(transaction.reminderNote), isNull(transaction.reminderDoneAt));

export { looksLikeBankFee } from "@/lib/reminder-presets";

export async function setReminder(userId: string, txId: string, note: string, due: string | null) {
  const res = await db
    .update(transaction)
    .set({ reminderNote: note, reminderDue: due, reminderDoneAt: null, reminderResolvedBy: null })
    .where(and(eq(transaction.id, txId), eq(transaction.userId, userId)))
    .returning({ id: transaction.id });
  return res.length > 0;
}

export async function completeReminder(userId: string, txId: string) {
  const res = await db
    .update(transaction)
    .set({ reminderDoneAt: new Date() })
    .where(and(eq(transaction.id, txId), eq(transaction.userId, userId), isNotNull(transaction.reminderNote)))
    .returning({ id: transaction.id });
  return res.length > 0;
}

export async function removeReminder(userId: string, txId: string) {
  await db
    .update(transaction)
    .set({ reminderNote: null, reminderDue: null, reminderDoneAt: null, reminderResolvedBy: null })
    .where(and(eq(transaction.id, txId), eq(transaction.userId, userId)));
}

export async function countReminders(userId: string, today = new Date().toISOString().slice(0, 10)) {
  const [r] = await db
    .select({
      open: count(),
      late: sql<number>`count(*) filter (where ${transaction.reminderDue} <= ${today})::int`,
    })
    .from(transaction)
    .where(and(eq(transaction.userId, userId), openReminder));
  return { open: r.open, late: r.late };
}

/**
 * Après un import : un rappel sur un débit est soldé tout seul quand le même montant revient
 * en crédit sur le même compte (ex. la banque rembourse la commission).
 */
export async function autoResolveReminders(userId: string, newTxIds: string[]) {
  if (newTxIds.length === 0) return [];
  const credits = await db
    .select({ id: transaction.id, accountId: transaction.accountId, amountCents: transaction.amountCents, bookingDate: transaction.bookingDate })
    .from(transaction)
    .where(and(eq(transaction.userId, userId), inArray(transaction.id, newTxIds), sql`${transaction.amountCents} > 0`));
  if (credits.length === 0) return [];
  const open = await db
    .select({ id: transaction.id, accountId: transaction.accountId, amountCents: transaction.amountCents, bookingDate: transaction.bookingDate })
    .from(transaction)
    .where(and(eq(transaction.userId, userId), openReminder, sql`${transaction.amountCents} < 0`))
    .orderBy(asc(transaction.bookingDate));
  const resolved: string[] = [];
  const used = new Set<string>();
  for (const r of open) {
    const c = credits.find((x) => !used.has(x.id) && x.accountId === r.accountId && x.amountCents === -r.amountCents && x.bookingDate >= r.bookingDate);
    if (!c) continue;
    used.add(c.id);
    await db
      .update(transaction)
      .set({ reminderDoneAt: new Date(), reminderResolvedBy: c.id })
      .where(and(eq(transaction.id, r.id), eq(transaction.userId, userId)));
    resolved.push(r.id);
  }
  return resolved;
}

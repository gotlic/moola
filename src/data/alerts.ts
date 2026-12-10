import "server-only";
import { and, count, desc, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { bankAccount, category, payee, transaction } from "@/db/schema";

// Lignes « louches » ou inexpliquées. Toutes les fonctions sont cloisonnées par userId.

export const ALERT_LABELS = {
  manual: "Inexpliquée",
  duplicate: "Doublon possible",
  unusual: "Montant inhabituel",
  new_large: "Gros montant, nouveau tiers",
} as const;

const DUPLICATE_MIN_CENTS = 1000; // pas d'alerte pour deux cafés identiques
const NEW_LARGE_CENTS = 15000;
const UNUSUAL_FACTOR = 3;
const UNUSUAL_MIN_GAP_CENTS = 3000;

/** Détecte les anomalies sur des lignes fraîchement importées. Renvoie le nombre d'alertes posées. */
export async function detectAlerts(userId: string, txIds: string[]) {
  if (txIds.length === 0) return 0;
  const fresh = await db
    .select()
    .from(transaction)
    .where(and(eq(transaction.userId, userId), inArray(transaction.id, txIds)));
  let flagged = 0;
  for (const tx of fresh) {
    if (tx.alertReason || tx.alertDismissed || tx.amountCents >= 0 || !tx.payeeId) continue;
    const abs = Math.abs(tx.amountCents);

    const others = await db
      .select({ id: transaction.id, amountCents: transaction.amountCents, bookingDate: transaction.bookingDate, accountId: transaction.accountId })
      .from(transaction)
      .where(and(eq(transaction.userId, userId), eq(transaction.payeeId, tx.payeeId), ne(transaction.id, tx.id)));

    let reason: "duplicate" | "unusual" | "new_large" | null = null;
    const day = new Date(tx.bookingDate).getTime();
    if (
      abs >= DUPLICATE_MIN_CENTS &&
      others.some(
        (o) => {
          // On ne signale que la 2e ligne de la paire (la plus récente).
          const gap = day - new Date(o.bookingDate).getTime();
          const earlier = gap > 0 || (gap === 0 && o.id < tx.id);
          return o.accountId === tx.accountId && o.amountCents === tx.amountCents && earlier && gap <= 2 * 86400_000;
        },
      )
    ) {
      reason = "duplicate";
    } else if (others.length === 0 && abs >= NEW_LARGE_CENTS) {
      reason = "new_large";
    } else if (others.length >= 3) {
      const avg = others.reduce((s, o) => s + Math.abs(o.amountCents), 0) / others.length;
      if (abs > avg * UNUSUAL_FACTOR && abs - avg > UNUSUAL_MIN_GAP_CENTS) reason = "unusual";
    }
    if (reason) {
      await db.update(transaction).set({ alertReason: reason }).where(eq(transaction.id, tx.id));
      flagged++;
    }
  }
  return flagged;
}

export async function flagTx(userId: string, txId: string, note: string | null) {
  const res = await db
    .update(transaction)
    .set({ alertReason: "manual", alertNote: note, alertDismissed: false })
    .where(and(eq(transaction.id, txId), eq(transaction.userId, userId)))
    .returning({ id: transaction.id });
  return res.length > 0;
}

export async function resolveAlert(userId: string, txId: string) {
  const res = await db
    .update(transaction)
    .set({ alertReason: null, alertNote: null, alertDismissed: true })
    .where(and(eq(transaction.id, txId), eq(transaction.userId, userId)))
    .returning({ id: transaction.id });
  return res.length > 0;
}

export async function countAlerts(userId: string) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(transaction)
    .where(and(eq(transaction.userId, userId), isNotNull(transaction.alertReason)));
  return n;
}

export async function listAlerts(userId: string) {
  return db
    .select({
      id: transaction.id,
      bookingDate: transaction.bookingDate,
      amountCents: transaction.amountCents,
      rawLabel: transaction.rawLabel,
      alertReason: transaction.alertReason,
      alertNote: transaction.alertNote,
      payeeName: payee.name,
      payeeIcon: payee.icon,
      categoryIcon: category.icon,
      accountName: bankAccount.name,
    })
    .from(transaction)
    .innerJoin(bankAccount, eq(bankAccount.id, transaction.accountId))
    .leftJoin(payee, eq(payee.id, transaction.payeeId))
    .leftJoin(category, eq(category.id, transaction.categoryId))
    .where(and(eq(transaction.userId, userId), isNotNull(transaction.alertReason)))
    .orderBy(desc(sql`${transaction.alertReason} = 'manual'`), desc(transaction.bookingDate));
}

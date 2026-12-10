import "server-only";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { transaction, userPref } from "@/db/schema";

// Date de départ de l'historique : commune à tous les comptes de l'utilisateur.

export async function getHistoryStart(userId: string): Promise<string | null> {
  const [p] = await db.select({ d: userPref.historyStart }).from(userPref).where(eq(userPref.userId, userId));
  return p?.d ?? null;
}

/** Nombre de lignes qui seraient effacées avec cette date de départ. */
export async function countLinesBefore(userId: string, start: string) {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(transaction)
    .where(and(eq(transaction.userId, userId), lt(transaction.bookingDate, start)));
  return n;
}

/**
 * Supprime les tiers qui n'ont plus aucune ligne ni règle. On garde ceux qui portent un savoir
 * (catégorie apprise, ancien nom renommé) : ils resserviront aux prochains imports.
 */
export async function deleteOrphanPayees(userId: string) {
  await db.execute(sql`
    delete from payee p
    where p.user_id = ${userId}
      and p.default_category_id is null
      and not exists (select 1 from payee_alias a where a.payee_id = p.id)
      and not exists (select 1 from "transaction" t where t.payee_id = p.id)
      and not exists (select 1 from rule r where r.payee_id = p.id)`);
}

/**
 * Fixe la date de départ (ou la retire avec null). Les lignes plus anciennes sont effacées
 * sur tous les comptes, et les prochains imports les ignoreront.
 */
export async function setHistoryStart(userId: string, start: string | null) {
  await db
    .insert(userPref)
    .values({ userId, historyStart: start })
    .onConflictDoUpdate({ target: userPref.userId, set: { historyStart: start, updatedAt: new Date() } });
  if (!start) return 0;
  const gone = await db
    .delete(transaction)
    .where(and(eq(transaction.userId, userId), lt(transaction.bookingDate, start)))
    .returning({ id: transaction.id });
  if (gone.length > 0) await deleteOrphanPayees(userId);
  return gone.length;
}

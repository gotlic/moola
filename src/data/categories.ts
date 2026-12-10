import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { category, transaction } from "@/db/schema";

// Toutes les fonctions exigent un userId : impossible de lire ou modifier
// les catégories d'un autre utilisateur.

/**
 * Catégories de l'utilisateur, avec combien de fois chacune a servi pour un débit et pour un crédit.
 * Pas de type « dépense / revenu » : le signe de chaque ligne suffit, et n'importe quelle
 * catégorie peut recevoir un remboursement qui vient en déduction.
 */
export async function listCategories(userId: string) {
  const usage = db
    .select({
      categoryId: transaction.categoryId,
      debits: sql<number>`count(*) filter (where ${transaction.amountCents} < 0)::int`.as("debits"),
      credits: sql<number>`count(*) filter (where ${transaction.amountCents} > 0)::int`.as("credits"),
    })
    .from(transaction)
    .where(eq(transaction.userId, userId))
    .groupBy(transaction.categoryId)
    .as("usage");
  return db
    .select({
      id: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      debits: sql<number>`coalesce(${usage.debits}, 0)`,
      credits: sql<number>`coalesce(${usage.credits}, 0)`,
    })
    .from(category)
    .leftJoin(usage, eq(usage.categoryId, category.id))
    .where(eq(category.userId, userId))
    .orderBy(asc(category.name));
}

export type CategoryInput = {
  name: string;
  icon: string;
  color: string;
};

export async function createCategory(userId: string, input: CategoryInput) {
  const [c] = await db
    .insert(category)
    .values({ ...input, userId })
    .returning({ id: category.id, name: category.name, icon: category.icon, color: category.color });
  return { ...c, debits: 0, credits: 0 };
}

export async function updateCategory(userId: string, id: string, input: CategoryInput) {
  const res = await db
    .update(category)
    .set(input)
    .where(and(eq(category.id, id), eq(category.userId, userId)))
    .returning({ id: category.id });
  return res.length > 0;
}

export async function deleteCategory(userId: string, id: string) {
  const res = await db
    .delete(category)
    .where(and(eq(category.id, id), eq(category.userId, userId)))
    .returning({ id: category.id });
  return res.length > 0;
}

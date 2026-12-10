import "server-only";
import type { CategoryKind } from "@/lib/default-categories";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { category } from "@/db/schema";

// Toutes les fonctions exigent un userId : impossible de lire ou modifier
// les catégories d'un autre utilisateur.

export async function listCategories(userId: string) {
  return db
    .select({
      id: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      kind: category.kind,
    })
    .from(category)
    .where(eq(category.userId, userId))
    .orderBy(asc(category.kind), asc(category.name));
}

export type CategoryInput = {
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
};

export async function createCategory(userId: string, input: CategoryInput) {
  const [c] = await db
    .insert(category)
    .values({ ...input, userId })
    .returning({ id: category.id, name: category.name, icon: category.icon, color: category.color, kind: category.kind });
  return c;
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

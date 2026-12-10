"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CATEGORY_KINDS } from "@/lib/default-categories";
import * as data from "@/data/categories";
import { requireUser } from "@/lib/session";

const schema = z.object({
  name: z.string().trim().min(1, "Donne un nom à ta catégorie").max(40),
  icon: z.string().trim().min(1).max(16),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  kind: z.enum(CATEGORY_KINDS),
});

export type ActionResult = { ok: true } | { ok: false; error: string };

function isUniqueViolation(e: unknown) {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}

export async function saveCategory(id: string | null, input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    if (id) {
      const ok = await data.updateCategory(user.id, z.uuid().parse(id), parsed.data);
      if (!ok) return { ok: false, error: "Catégorie introuvable" };
    } else {
      await data.createCategory(user.id, parsed.data);
    }
  } catch (e) {
    if (isUniqueViolation(e)) return { ok: false, error: "Tu as déjà une catégorie avec ce nom" };
    throw e;
  }
  revalidatePath("/app/categories");
  return { ok: true };
}

export async function removeCategory(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const ok = await data.deleteCategory(user.id, z.uuid().parse(id));
  revalidatePath("/app/categories");
  return ok ? { ok: true } : { ok: false, error: "Catégorie introuvable" };
}

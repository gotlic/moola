"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import * as alerts from "@/data/alerts";
import * as brain from "@/data/brain";
import * as categories from "@/data/categories";
import * as reminders from "@/data/reminders";
import { identifyMerchant } from "@/lib/identify";
import { requireUser } from "@/lib/session";

const id = z.uuid();
const refresh = () => revalidatePath("/app", "layout");

export async function classifyAction(txId: string, categoryId: string) {
  const user = await requireUser();
  const res = await brain.classify(user.id, id.parse(txId), id.parse(categoryId));
  refresh();
  return { ok: Boolean(res), similar: res?.similar ?? [] };
}

export async function renameTxPayeeAction(txId: string, name: string) {
  const user = await requireUser();
  const clean = z.string().trim().min(1).max(60).parse(name);
  const p = await brain.setTxPayee(user.id, id.parse(txId), clean);
  if (!p) throw new Error("Ligne introuvable");
  const lines = await brain.countPayeeLines(user.id, p.id);
  refresh();
  return { id: p.id, name: p.name, lines };
}

const condition = z.object({
  field: z.enum(["label", "payee", "amount"]),
  op: z.enum(["contains", "equals", "starts_with", "lt", "gt"]),
  value: z.string().trim().min(1).max(80),
});
const ruleInput = z.object({
  conditions: z.array(condition).min(1).max(5),
  categoryId: id.nullable(),
  payeeName: z.string().trim().max(60).nullable().transform((v) => v || null),
  priority: z.number().int().min(0).max(100),
  applyToAll: z.boolean(),
});

export async function saveRuleAction(ruleId: string | null, input: unknown) {
  const user = await requireUser();
  const parsed = ruleInput.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Règle incomplète : il faut au moins une condition." };
  if (!parsed.data.categoryId && !parsed.data.payeeName) return { ok: false as const, error: "Choisis un intitulé, une catégorie, ou les deux 👇" };
  const res = await brain.saveRule(user.id, ruleId ? id.parse(ruleId) : null, parsed.data);
  refresh();
  return res ? { ok: true as const, applied: res.applied, renamed: res.renamed } : { ok: false as const, error: "Règle introuvable" };
}

export async function previewRuleAction(conditions: unknown) {
  const user = await requireUser();
  const parsed = z.array(condition).min(1).safeParse(conditions);
  if (!parsed.success) return { count: 0, examples: [] as string[] };
  return brain.previewRule(user.id, parsed.data);
}

export async function deleteRuleAction(ruleId: string) {
  const user = await requireUser();
  await brain.deleteRule(user.id, id.parse(ruleId));
  refresh();
}

export async function updatePayeeAction(payeeId: string, input: unknown) {
  const user = await requireUser();
  const data = z
    .object({ name: z.string().trim().min(1).max(60), icon: z.string().max(16).nullable(), defaultCategoryId: id.nullable() })
    .parse(input);
  const res = await brain.updatePayee(user.id, id.parse(payeeId), data);
  refresh();
  return res;
}

export async function deletePayeeAction(payeeId: string) {
  const user = await requireUser();
  await brain.deletePayee(user.id, id.parse(payeeId));
  refresh();
}

export async function flagAction(txId: string, note: string) {
  const user = await requireUser();
  const clean = z.string().trim().max(200).parse(note);
  await alerts.flagTx(user.id, id.parse(txId), clean || null);
  refresh();
}

export async function resolveAlertAction(txId: string) {
  const user = await requireUser();
  await alerts.resolveAlert(user.id, id.parse(txId));
  refresh();
}

export async function quickCreateCategoryAction(input: unknown) {
  const user = await requireUser();
  const data = z
    .object({
      name: z.string().trim().min(1).max(40),
      icon: z.string().trim().min(1).max(16),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    })
    .safeParse(input);
  if (!data.success) return { ok: false as const, error: "Donne un nom à ta catégorie" };
  try {
    const c = await categories.createCategory(user.id, data.data);
    refresh();
    return { ok: true as const, category: c };
  } catch {
    return { ok: false as const, error: "Tu as déjà une catégorie avec ce nom" };
  }
}

/** « C'est quoi ? » : cherche sur Internet le commerce derrière le libellé d'une de tes lignes. */
export async function identifyAction(txId: string) {
  const user = await requireUser();
  const tx = await brain.getOwnedTx(user.id, id.parse(txId));
  if (!tx) return { ok: false as const, reason: "error" as const };
  const cats = await categories.listCategories(user.id);
  const res = await identifyMerchant(tx.rawLabel, tx.amountCents, cats.map((c) => c.name));
  if (!res.ok) return res;
  const cat = res.result.categoryName ? cats.find((c) => c.name === res.result.categoryName) : undefined;
  return { ok: true as const, result: { ...res.result, categoryId: cat?.id ?? null } };
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function setReminderAction(txId: string, note: string, due: string | null) {
  const user = await requireUser();
  const clean = z.string().trim().min(1, "Dis-moi quoi te rappeler").max(200).parse(note);
  await reminders.setReminder(user.id, id.parse(txId), clean, due ? day.parse(due) : null);
  refresh();
}

export async function completeReminderAction(txId: string) {
  const user = await requireUser();
  await reminders.completeReminder(user.id, id.parse(txId));
  refresh();
}

export async function removeReminderAction(txId: string) {
  const user = await requireUser();
  await reminders.removeReminder(user.id, id.parse(txId));
  refresh();
}

/** « Plus tard » : mémorisé, pour que la ligne ne revienne pas en tête au prochain passage. */
export async function skipAction(txId: string) {
  const user = await requireUser();
  await brain.skipTx(user.id, id.parse(txId));
}

/** Précision libre sur une ligne (vide = on l'efface). */
export async function setMemoAction(txId: string, memo: string) {
  const user = await requireUser();
  const clean = z.string().trim().max(120).parse(memo);
  await brain.setMemo(user.id, id.parse(txId), clean || null);
  refresh();
  return clean || null;
}

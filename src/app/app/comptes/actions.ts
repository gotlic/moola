"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import * as data from "@/data/banking";
import { getProvider } from "@/lib/banking";
import { decodeBytes, parseBankCsv } from "@/lib/import/csv";
import { countLinesBefore, setHistoryStart } from "@/data/history";
import { requireUser } from "@/lib/session";

export type ImportResult = { ok: true; added: number; duplicates: number; skipped: number } | { ok: false; error: string };

const MAX_CSV_BYTES = 5 * 1024 * 1024;

export async function importCsv(formData: FormData): Promise<ImportResult> {
  const user = await requireUser();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choisis un fichier CSV" };
  if (file.size > MAX_CSV_BYTES) return { ok: false, error: "Fichier trop gros (5 Mo max)" };

  let accountId = String(formData.get("accountId") ?? "");
  if (accountId === "new") {
    const fields = z
      .object({ name: z.string().trim().min(1).max(60), bank: z.string().trim().min(1).max(60) })
      .safeParse({ name: formData.get("newName"), bank: formData.get("newBank") });
    if (!fields.success) return { ok: false, error: "Donne un nom au compte et à la banque" };
    accountId = await data.createManualAccount(user.id, fields.data.name, fields.data.bank, "🏦");
  } else if (!z.uuid().safeParse(accountId).success || !(await data.getOwnedAccount(user.id, accountId))) {
    return { ok: false, error: "Compte introuvable" };
  }

  try {
    const { lines, skipped } = parseBankCsv(decodeBytes(new Uint8Array(await file.arrayBuffer())));
    const added = await data.insertLines(user.id, accountId, lines, "csv");
    revalidatePath("/app", "layout");
    return { ok: true, added, duplicates: lines.length - added, skipped };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function connectBank(bankName: string, country: string, maxConsentDays?: number) {
  const user = await requireUser();
  const provider = getProvider();
  if (!provider) throw new Error("Connecteur bancaire non configuré");
  const bank = z.string().min(1).max(100).parse(bankName);
  const ctry = z.string().length(2).parse(country);

  const state = randomBytes(24).toString("base64url");
  await data.createPendingConnection(user.id, provider.id, bank, ctry, state);
  const days = Math.min(maxConsentDays ?? 90, 180);
  const { url } = await provider.startAuth({
    bank,
    country: ctry,
    state,
    redirectUrl: `${process.env.BETTER_AUTH_URL}/api/banks/callback`,
    validUntil: new Date(Date.now() + days * 86400_000),
  });
  redirect(url);
}

export async function syncNow() {
  const user = await requireUser();
  const provider = getProvider();
  if (!provider) return { added: 0 };
  const added = await data.syncUser(user.id, provider);
  revalidatePath("/app", "layout");
  return { added };
}

export async function deleteAccountAction(accountId: string) {
  const user = await requireUser();
  const ok = await data.deleteAccount(user.id, z.uuid().parse(accountId));
  revalidatePath("/app", "layout");
  return ok;
}

const isoDate = z.iso.date();

export async function previewHistoryStartAction(start: string) {
  const user = await requireUser();
  return countLinesBefore(user.id, isoDate.parse(start));
}

export async function setHistoryStartAction(start: string | null) {
  const user = await requireUser();
  const deleted = await setHistoryStart(user.id, start === null ? null : isoDate.parse(start));
  revalidatePath("/app", "layout");
  return { deleted };
}

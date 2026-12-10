import { normalize } from "@/lib/brain/clean";

/** Frais bancaires typiques : Moola propose d'office « à faire annuler ». */
const BANK_FEE = /\b(COMMISSIONS?|FRAIS|AGIOS|COTISATION|INTERETS DEBITEURS|REJET|INCIDENT|DEPASSEMENT|LETTRE D.?INFORMATION)\b/;

export function looksLikeBankFee(rawLabel: string, amountCents: number) {
  return amountCents < 0 && BANK_FEE.test(normalize(rawLabel));
}

export const REMINDER_PRESETS = [
  { icon: "🏦", text: "Commission à faire annuler" },
  { icon: "↩️", text: "Remboursement attendu" },
  { icon: "📞", text: "À contester" },
  { icon: "🧾", text: "Garder le justificatif" },
];

export const DUE_PRESETS = [
  { label: "Sans date", days: null },
  { label: "Dans 1 semaine", days: 7 },
  { label: "Dans 2 semaines", days: 14 },
  { label: "Dans 1 mois", days: 30 },
];

export function inDays(days: number, from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatDue(due: string) {
  return new Date(`${due}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function isLate(due: string | null, today = new Date().toISOString().slice(0, 10)) {
  return Boolean(due && due <= today);
}

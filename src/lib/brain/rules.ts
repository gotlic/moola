import { normalize } from "./clean";

export type RuleField = "label" | "payee" | "amount";
export type RuleOperator = "contains" | "equals" | "starts_with" | "lt" | "gt";
export type RuleCondition = { field: RuleField; op: RuleOperator; value: string };

export type RuleLike = {
  id: string;
  conditions: RuleCondition[];
  categoryId: string | null;
  payeeId: string | null;
  priority: number;
};

export type TxFacts = { rawLabel: string; payeeName?: string | null; amountCents: number };

export function conditionMatches(c: RuleCondition, tx: TxFacts): boolean {
  if (c.field === "amount") {
    // Les montants de règle sont saisis en euros, en valeur absolue (« dépense de plus de 50 € »).
    const target = Math.round(parseFloat(c.value.replace(",", ".")) * 100);
    if (Number.isNaN(target)) return false;
    const abs = Math.abs(tx.amountCents);
    if (c.op === "lt") return abs < target;
    if (c.op === "gt") return abs > target;
    if (c.op === "equals") return abs === target;
    return false;
  }
  const hay = normalize(c.field === "payee" ? (tx.payeeName ?? "") : tx.rawLabel);
  const needle = normalize(c.value);
  if (!needle) return false;
  if (c.op === "contains") return hay.includes(needle);
  if (c.op === "equals") return hay === needle;
  if (c.op === "starts_with") return hay.startsWith(needle);
  return false;
}

/** Première règle (par priorité décroissante) dont toutes les conditions sont vraies. */
export function findMatchingRule<R extends RuleLike>(rules: R[], tx: TxFacts): R | null {
  const sorted = [...rules].sort((a, b) => b.priority - a.priority);
  return sorted.find((r) => r.conditions.length > 0 && r.conditions.every((c) => conditionMatches(c, tx))) ?? null;
}

export function describeCondition(c: RuleCondition) {
  const field = { label: "le libellé", payee: "le tiers", amount: "le montant" }[c.field];
  const op = {
    contains: "contient",
    equals: c.field === "amount" ? "vaut" : "est",
    starts_with: "commence par",
    lt: "est inférieur à",
    gt: "est supérieur à",
  }[c.op];
  return `${field} ${op} « ${c.value}${c.field === "amount" ? " €" : ""} »`;
}

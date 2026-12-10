"use client";

import { Plus, Trash2, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { CategoryGrid, type Cat } from "@/components/category-grid";
import { describeCondition, type RuleCondition } from "@/lib/brain/rules";
import { deleteRuleAction, previewRuleAction, saveRuleAction } from "../brain-actions";

type Rule = {
  id: string;
  conditions: RuleCondition[];
  categoryId: string | null;
  priority: number;
  hits: number;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  payeeName: string | null;
};

type Draft = { id: string | null; conditions: RuleCondition[]; categoryId: string | null; payeeName: string; priority: number; applyToAll: boolean };

const FIELDS = [
  { value: "label", label: "Le libellé" },
  { value: "payee", label: "Le tiers" },
  { value: "amount", label: "Le montant (€)" },
] as const;
const OPS: Record<RuleCondition["field"], { value: RuleCondition["op"]; label: string }[]> = {
  label: [{ value: "contains", label: "contient" }, { value: "starts_with", label: "commence par" }, { value: "equals", label: "est exactement" }],
  payee: [{ value: "equals", label: "est" }, { value: "contains", label: "contient" }],
  amount: [{ value: "gt", label: "est supérieur à" }, { value: "lt", label: "est inférieur à" }, { value: "equals", label: "vaut" }],
};

const newDraft = (label = ""): Draft => ({
  id: null,
  conditions: [{ field: "label", op: "contains", value: label }],
  categoryId: null,
  payeeName: "",
  priority: 0,
  applyToAll: false,
});

export function RulesManager({ rules, categories, prefill }: { rules: Rule[]; categories: Cat[]; prefill: string | null }) {
  const [draft, setDraft] = useState<Draft | null>(prefill !== null ? newDraft(prefill) : null);
  const [previewState, setPreview] = useState<{ key: string; count: number; examples: string[] } | null>(null);
  const previewKey = draft && draft.conditions.every((c) => c.value.trim()) ? JSON.stringify(draft.conditions) : null;
  const preview = previewState && previewState.key === previewKey ? previewState : null;
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Aperçu en direct : combien de lignes cette règle toucherait.
  useEffect(() => {
    if (!previewKey) return;
    const t = setTimeout(
      () => previewRuleAction(JSON.parse(previewKey)).then((r) => setPreview({ key: previewKey, ...r })),
      300,
    );
    return () => clearTimeout(t);
  }, [previewKey]);

  const setCond = (i: number, patch: Partial<RuleCondition>) =>
    setDraft((d) => d && { ...d, conditions: d.conditions.map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  function save() {
    if (!draft) return;
    if (!draft.categoryId && !draft.payeeName.trim()) return setError("Choisis un intitulé, une catégorie, ou les deux 👇");
    startTransition(async () => {
      const res = await saveRuleAction(draft.id, { ...draft, payeeName: draft.payeeName.trim() || null });
      if (!res.ok) return setError(res.error);
      setDraft(null);
      setError(null);
      const parts = [
        res.renamed ? `${res.renamed} ligne${res.renamed > 1 ? "s" : ""} renommée${res.renamed > 1 ? "s" : ""}` : null,
        res.applied ? `${res.applied} rangée${res.applied > 1 ? "s" : ""}` : null,
      ].filter(Boolean);
      setMsg(parts.length ? `Règle enregistrée : ${parts.join(", ")} ✨` : "Règle enregistrée ✨");
      setTimeout(() => setMsg(null), 3000);
    });
  }

  const input = "rounded-xl border-2 border-violet-100 bg-white px-3 py-2 outline-none focus:border-violet-500";

  return (
    <div className="space-y-4">
      {msg && <p className="animate-pop rounded-2xl bg-green-50 p-4 font-bold text-green-700">{msg}</p>}

      {rules.length === 0 && !draft && (
        <div className="rounded-3xl border-2 border-dashed border-violet-200 p-10 text-center">
          <p className="text-6xl">🪄</p>
          <p className="mt-3 text-lg font-bold">Pas encore de règle</p>
          <p className="text-slate-500">Moola apprend déjà tout seul quand tu tries tes lignes. Les règles servent pour les cas plus fins.</p>
        </div>
      )}

      <div className="space-y-2">
        {rules.map((r, i) => (
          <button
            key={r.id}
            onClick={() => setDraft({ id: r.id, conditions: r.conditions, categoryId: r.categoryId, payeeName: r.payeeName ?? "", priority: r.priority, applyToAll: false })}
            style={{ animationDelay: `${i * 30}ms` }}
            className="animate-pop flex w-full items-center gap-4 rounded-3xl bg-white p-4 text-left shadow transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl" style={{ backgroundColor: r.categoryColor ?? "#e2e8f0" }}>
              {r.categoryIcon ?? (r.payeeName ? "✏️" : "❔")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                Si {r.conditions.map(describeCondition).join(" et ")}
              </p>
              <p className="text-sm text-slate-500">
                alors {r.payeeName && <>l&apos;intitulé est <b className="text-slate-700">« {r.payeeName} »</b>{r.categoryName ? " et c'est " : ""}</>}
                {r.categoryName && <>{r.categoryIcon} {r.categoryName}</>}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-700">{r.hits} ligne{r.hits > 1 ? "s" : ""}</span>
          </button>
        ))}
      </div>

      {!draft && (
        <button
          onClick={() => setDraft(newDraft())}
          className="flex w-full items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-violet-200 p-4 font-bold text-violet-600 transition hover:bg-violet-50"
        >
          <Plus className="h-5 w-5" /> Nouvelle règle
        </button>
      )}

      {draft && (
        <div className="animate-pop space-y-4 rounded-3xl bg-white p-6 shadow-xl shadow-violet-100">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-black">{draft.id ? "Modifier la règle" : "Nouvelle règle"}</h2>
            <button onClick={() => { setDraft(null); setError(null); }} className="rounded-full p-1 hover:bg-slate-100" aria-label="Fermer"><X className="h-5 w-5" /></button>
          </div>

          <p className="font-bold text-violet-600">SI</p>
          {draft.conditions.map((c, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              {i > 0 && <span className="text-sm font-bold text-slate-400">ET</span>}
              <select
                value={c.field}
                onChange={(e) => {
                  const field = e.target.value as RuleCondition["field"];
                  setCond(i, { field, op: OPS[field][0].value });
                }}
                className={input}
              >
                {FIELDS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
              <select value={c.op} onChange={(e) => setCond(i, { op: e.target.value as RuleCondition["op"] })} className={input}>
                {OPS[c.field].map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <input
                value={c.value}
                onChange={(e) => setCond(i, { value: e.target.value })}
                placeholder={c.field === "amount" ? "50" : "ex : piano"}
                inputMode={c.field === "amount" ? "decimal" : "text"}
                autoFocus={i === 0}
                className={`${input} min-w-0 flex-1`}
              />
              {draft.conditions.length > 1 && (
                <button onClick={() => setDraft({ ...draft, conditions: draft.conditions.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-red-500" aria-label="Retirer">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          {draft.conditions.length < 5 && (
            <button
              onClick={() => setDraft({ ...draft, conditions: [...draft.conditions, { field: "amount", op: "gt", value: "" }] })}
              className="text-sm font-bold text-violet-600 hover:underline"
            >
              + Ajouter une condition
            </button>
          )}

          {preview && (
            <p className="rounded-2xl bg-slate-50 p-3 text-sm">
              {preview.count === 0
                ? "🔍 Aucune ligne existante ne correspond pour l'instant."
                : <>🔍 <b>{preview.count} ligne{preview.count > 1 ? "s" : ""}</b> correspondent{preview.examples.length ? <> (ex : {preview.examples.join(", ")})</> : null}</>}
            </p>
          )}

          <p className="font-bold text-violet-600">ALORS</p>
          <label className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-700">✏️ l&apos;intitulé est</span>
            <input
              value={draft.payeeName}
              onChange={(e) => setDraft({ ...draft, payeeName: e.target.value })}
              placeholder="facultatif, ex : Pilgrim (rémunération gérant)"
              maxLength={60}
              className={`${input} min-w-0 flex-1`}
            />
          </label>
          <div className="flex items-center justify-between">
            <p className="font-bold text-slate-700">🗂️ et la catégorie est… <span className="font-normal text-slate-400">(facultatif)</span></p>
            {draft.categoryId && (
              <button onClick={() => setDraft({ ...draft, categoryId: null })} className="text-sm font-bold text-slate-400 hover:text-red-500">Aucune catégorie</button>
            )}
          </div>
          <CategoryGrid categories={categories} onPick={(c) => setDraft({ ...draft, categoryId: draft.categoryId === c.id ? null : c.id })} highlight={draft.categoryId} />

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={draft.applyToAll} onChange={(e) => setDraft({ ...draft, applyToAll: e.target.checked })} className="h-4 w-4 accent-violet-600" />
            Appliquer aussi aux lignes déjà rangées automatiquement (tes choix manuels ne bougent pas)
          </label>
          <label className="flex items-center gap-2 text-sm">
            Priorité
            <input
              type="number"
              min={0}
              max={100}
              value={draft.priority}
              onChange={(e) => setDraft({ ...draft, priority: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
              className={`${input} w-20 py-1`}
            />
            <span className="text-slate-400">(la plus haute gagne si plusieurs règles collent)</span>
          </label>

          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}

          <div className="flex gap-2">
            {draft.id && (
              <button
                onClick={() => startTransition(async () => { await deleteRuleAction(draft.id!); setDraft(null); })}
                disabled={pending}
                className="flex items-center gap-1 rounded-xl bg-red-50 px-4 py-3 font-bold text-red-600 transition hover:bg-red-100"
              >
                <Trash2 className="h-4 w-4" /> Supprimer
              </button>
            )}
            <button onClick={save} disabled={pending} className="flex-1 rounded-xl bg-violet-600 py-3 font-bold text-white transition hover:bg-violet-700 disabled:opacity-50">
              {pending ? "…" : "Enregistrer ✨"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { Search, Trash2, X } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { CategoryGrid, type Cat } from "@/components/category-grid";
import { ICON_CHOICES } from "@/lib/default-categories";
import { formatCents } from "@/lib/format";
import { deletePayeeAction, updatePayeeAction } from "../brain-actions";

type Payee = { id: string; name: string; icon: string | null; defaultCategoryId: string | null; lines: number; totalCents: number };

export function PayeesManager({ payees, categories }: { payees: Payee[]; categories: Cat[] }) {
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Payee | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const cat = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const list = payees.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));

  function save() {
    if (!edit) return;
    const e = edit;
    startTransition(async () => {
      const res = await updatePayeeAction(e.id, { name: e.name, icon: e.icon, defaultCategoryId: e.defaultCategoryId });
      setEdit(null);
      setMsg(res.merged ? `Fusionné avec le tiers « ${e.name} » existant 🤝` : "Enregistré ✨");
      setTimeout(() => setMsg(null), 2500);
    });
  }

  return (
    <div className="space-y-4">
      {msg && <p className="animate-pop rounded-2xl bg-green-50 p-4 font-bold text-green-700">{msg}</p>}
      <label className="flex items-center gap-2 rounded-2xl border-2 border-violet-100 bg-white px-3 focus-within:border-violet-500">
        <Search className="h-4 w-4 text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un tiers…" className="w-full py-2 outline-none" />
      </label>

      {payees.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-violet-200 p-10 text-center">
          <p className="text-6xl">🏪</p>
          <p className="mt-3 text-lg font-bold">Aucun tiers pour l&apos;instant</p>
          <p className="text-slate-500">Ils apparaîtront dès que tes premières lignes seront importées.</p>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => {
            const c = p.defaultCategoryId ? cat.get(p.defaultCategoryId) : undefined;
            return (
              <button
                key={p.id}
                onClick={() => { setEdit(p); setConfirm(false); }}
                className="flex items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl" style={{ backgroundColor: c ? `${c.color}33` : "#f1f5f9" }}>
                  {p.icon ?? c?.icon ?? "🏪"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{p.name}</p>
                  <p className="text-xs text-slate-500">
                    {p.lines} ligne{p.lines > 1 ? "s" : ""} · {formatCents(p.totalCents)}
                  </p>
                </div>
                <span className="shrink-0 rounded-full px-2 py-1 text-xs font-bold" style={{ backgroundColor: c ? `${c.color}26` : "#fef3c7" }}>
                  {c ? `${c.icon} ${c.name}` : "❔ à définir"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {edit && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center" onClick={() => setEdit(null)}>
          <div onClick={(e) => e.stopPropagation()} className="animate-pop max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black">Modifier le tiers</h3>
              <button onClick={() => setEdit(null)} className="rounded-full p-1 hover:bg-slate-100" aria-label="Fermer"><X className="h-5 w-5" /></button>
            </div>
            <input
              value={edit.name}
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              className="w-full rounded-xl border-2 border-violet-100 px-4 py-3 text-lg font-bold outline-none focus:border-violet-500"
            />
            <p className="text-xs text-slate-400">Astuce : donne-lui le nom d&apos;un tiers existant pour les fusionner.</p>
            <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
              {ICON_CHOICES.map((i) => (
                <button key={i} onClick={() => setEdit({ ...edit, icon: i })} className={`rounded-lg p-1 text-xl transition hover:scale-125 ${edit.icon === i ? "bg-violet-100 ring-2 ring-violet-500" : ""}`}>{i}</button>
              ))}
            </div>
            <p className="font-bold">Toujours ranger dans…</p>
            <CategoryGrid categories={categories} highlight={edit.defaultCategoryId} onPick={(c) => setEdit({ ...edit, defaultCategoryId: edit.defaultCategoryId === c.id ? null : c.id })} />
            <div className="flex gap-2">
              <button
                onClick={() => (confirm ? startTransition(async () => { await deletePayeeAction(edit.id); setEdit(null); }) : setConfirm(true))}
                className={`flex items-center gap-1 rounded-xl px-4 py-3 font-bold transition ${confirm ? "bg-red-600 text-white" : "bg-red-50 text-red-600 hover:bg-red-100"}`}
              >
                <Trash2 className="h-4 w-4" /> {confirm ? "Sûr ?" : "Supprimer"}
              </button>
              <button onClick={save} disabled={pending} className="flex-1 rounded-xl bg-violet-600 py-3 font-bold text-white transition hover:bg-violet-700 disabled:opacity-50">
                {pending ? "…" : "Enregistrer ✨"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

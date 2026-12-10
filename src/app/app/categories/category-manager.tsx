"use client";

import { Plus, Trash2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { CATEGORY_KINDS, ICON_CHOICES, KIND_LABEL, PALETTE, type CategoryKind } from "@/lib/default-categories";
import { removeCategory, saveCategory } from "./actions";

type Category = {
  id: string;
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
};

type Draft = Omit<Category, "id"> & { id: string | null };

const EMPTY: Draft = { id: null, name: "", icon: "⭐", color: PALETTE[0], kind: "expense" };

export function CategoryManager({ categories }: { categories: Category[] }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  function open(d: Draft) {
    setDraft(d);
    setError(null);
    setConfirmDelete(false);
  }

  function submit() {
    if (!draft) return;
    startTransition(async () => {
      const { id, ...input } = draft;
      const res = await saveCategory(id, input);
      if (res.ok) setDraft(null);
      else setError(res.error);
    });
  }

  function destroy() {
    if (!draft?.id) return;
    if (!confirmDelete) return setConfirmDelete(true);
    startTransition(async () => {
      const res = await removeCategory(draft.id!);
      if (res.ok) setDraft(null);
      else setError(res.error);
    });
  }

  const sections = [
    { kind: "expense" as const, title: "Dépenses 💸", hint: "" },
    { kind: "both" as const, title: "Les deux ↕️", hint: "des dépenses et des remboursements, comptés ensemble (ex. Santé : soins − CPAM)" },
    { kind: "income" as const, title: "Revenus 💰", hint: "" },
  ];

  return (
    <>
      {sections.map((s) => (
        <section key={s.kind} className="space-y-3">
          <h2 className="text-lg font-bold text-slate-700">
            {s.title} {s.hint && <span className="text-sm font-normal text-slate-400">· {s.hint}</span>}
          </h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">
            {categories
              .filter((c) => c.kind === s.kind)
              .map((c, i) => (
                <button
                  key={c.id}
                  onClick={() => open(c)}
                  style={{ animationDelay: `${i * 30}ms`, backgroundColor: `${c.color}1a` }}
                  className="animate-pop group flex flex-col items-center gap-2 rounded-3xl p-4 transition hover:-translate-y-1 hover:shadow-lg"
                >
                  <span
                    className="hover-wiggle flex h-14 w-14 items-center justify-center rounded-2xl text-3xl shadow-sm"
                    style={{ backgroundColor: c.color }}
                  >
                    {c.icon}
                  </span>
                  <span className="text-center text-sm font-bold leading-tight">{c.name}</span>
                </button>
              ))}
            <button
              onClick={() => open({ ...EMPTY, kind: s.kind })}
              className="flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-violet-200 p-4 text-violet-500 transition hover:border-violet-400 hover:bg-violet-50"
            >
              <Plus className="h-8 w-8" />
              <span className="text-sm font-bold">Ajouter</span>
            </button>
          </div>
        </section>
      ))}

      {draft && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center" onClick={() => setDraft(null)}>
          <div onClick={(e) => e.stopPropagation()} className="animate-pop w-full max-w-md space-y-5 rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black">{draft.id ? "Modifier" : "Nouvelle catégorie"}</h3>
              <button onClick={() => setDraft(null)} className="rounded-full p-1 hover:bg-slate-100" aria-label="Fermer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-4xl" style={{ backgroundColor: draft.color }}>
                {draft.icon}
              </span>
              <input
                autoFocus
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && submit()}
                placeholder="Nom"
                maxLength={40}
                className="w-full rounded-xl border-2 border-violet-100 px-4 py-3 text-lg font-bold outline-none focus:border-violet-500"
              />
            </div>

            <div className="flex gap-2 rounded-2xl bg-slate-100 p-1">
              {CATEGORY_KINDS.map((k) => (
                <button
                  key={k}
                  onClick={() => setDraft({ ...draft, kind: k })}
                  className={`flex-1 rounded-xl py-2 font-bold transition ${draft.kind === k ? "bg-white shadow" : "text-slate-500"}`}
                >
                  {KIND_LABEL[k].short} {KIND_LABEL[k].icon}
                </button>
              ))}
            </div>

            <div className="grid max-h-40 grid-cols-8 gap-1 overflow-y-auto">
              {ICON_CHOICES.map((icon) => (
                <button
                  key={icon}
                  onClick={() => setDraft({ ...draft, icon })}
                  className={`rounded-xl p-1 text-2xl transition hover:scale-125 ${draft.icon === icon ? "bg-violet-100 ring-2 ring-violet-500" : ""}`}
                >
                  {icon}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {PALETTE.map((color) => (
                <button
                  key={color}
                  onClick={() => setDraft({ ...draft, color })}
                  aria-label={`Couleur ${color}`}
                  className={`h-8 w-8 rounded-full transition hover:scale-110 ${draft.color === color ? "ring-4 ring-offset-2" : ""}`}
                  style={{ backgroundColor: color, ["--tw-ring-color" as string]: color }}
                />
              ))}
            </div>

            {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}

            <div className="flex gap-2">
              {draft.id && (
                <button
                  onClick={destroy}
                  disabled={pending}
                  className={`flex items-center gap-1 rounded-xl px-4 py-3 font-bold transition ${confirmDelete ? "bg-red-600 text-white" : "bg-red-50 text-red-600 hover:bg-red-100"}`}
                >
                  <Trash2 className="h-4 w-4" />
                  {confirmDelete ? "Sûr ?" : "Supprimer"}
                </button>
              )}
              <button
                onClick={submit}
                disabled={pending}
                className="flex-1 rounded-xl bg-violet-600 py-3 font-bold text-white transition hover:bg-violet-700 disabled:opacity-50"
              >
                {pending ? "…" : "Enregistrer ✨"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

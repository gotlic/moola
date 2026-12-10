"use client";

import { Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { quickCreateCategoryAction } from "@/app/app/brain-actions";
import { CATEGORY_KINDS, ICON_CHOICES, KIND_LABEL, PALETTE, type CategoryKind } from "@/lib/default-categories";

export type Cat = { id: string; name: string; icon: string; color: string; kind: CategoryKind };

export function CategoryGrid({
  categories,
  onPick,
  highlight,
  disabled,
  showShortcuts,
  wide,
  allowCreate = true,
  defaultKind = "expense",
}: {
  categories: Cat[];
  onPick: (c: Cat) => void;
  highlight?: string | null;
  disabled?: boolean;
  showShortcuts?: boolean;
  wide?: boolean;
  /** Affiche une tuile « + Nouvelle » pour créer une catégorie sans quitter l'écran. */
  allowCreate?: boolean;
  defaultKind?: CategoryKind;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("⭐");
  const [kind, setKind] = useState<CategoryKind>(defaultKind);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const color = PALETTE[categories.length % PALETTE.length];

  function create() {
    startTransition(async () => {
      const res = await quickCreateCategoryAction({ name, icon, color, kind });
      if (!res.ok) return setError(res.error);
      setCreating(false);
      setName("");
      setIcon("⭐");
      setError(null);
      onPick(res.category);
    });
  }

  return (
    <div className={`grid grid-cols-3 gap-2 sm:grid-cols-4 ${wide ? "xl:grid-cols-5" : ""}`}>
      {categories.map((c, i) => (
        <button
          key={c.id}
          disabled={disabled}
          onClick={() => onPick(c)}
          className={`relative flex flex-col items-center gap-1 rounded-2xl p-2 transition hover:-translate-y-0.5 hover:shadow-md active:scale-95 disabled:opacity-50 ${highlight === c.id ? "ring-2 ring-violet-500" : ""}`}
          style={{ backgroundColor: `${c.color}1f` }}
        >
          {showShortcuts && i < 9 && (
            <kbd className="absolute left-1.5 top-1 hidden text-[10px] font-bold text-slate-400 sm:block">{i + 1}</kbd>
          )}
          <span className="flex h-10 w-10 items-center justify-center rounded-xl text-2xl" style={{ backgroundColor: c.color }}>
            {c.icon}
          </span>
          <span className="text-center text-xs font-bold leading-tight">{c.name}</span>
        </button>
      ))}

      {allowCreate && !creating && (
        <button
          onClick={() => { setCreating(true); setKind(defaultKind); }}
          disabled={disabled}
          className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-violet-200 p-2 text-violet-500 transition hover:border-violet-400 hover:bg-violet-50"
        >
          <Plus className="h-7 w-7" />
          <span className="text-xs font-bold">Nouvelle</span>
        </button>
      )}

      {creating && (
        <form
          onSubmit={(e) => { e.preventDefault(); create(); }}
          onKeyDown={(e) => e.stopPropagation()}
          className="animate-pop col-span-full space-y-3 rounded-2xl border-2 border-violet-200 bg-violet-50/50 p-4"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-3xl" style={{ backgroundColor: color }}>{icon}</span>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nom de la catégorie (ex : Enfants)"
              maxLength={40}
              className="w-full rounded-xl border-2 border-violet-100 bg-white px-3 py-2 font-bold outline-none focus:border-violet-500"
            />
            <div className="flex shrink-0 rounded-xl bg-white p-1 text-sm font-bold">
              {CATEGORY_KINDS.map((k) => (
                <button key={k} type="button" title={KIND_LABEL[k].long} onClick={() => setKind(k)} className={`rounded-lg px-2 py-1 ${kind === k ? "bg-violet-600 text-white" : "text-slate-500"}`}>
                  {KIND_LABEL[k].icon}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {ICON_CHOICES.map((i) => (
              <button key={i} type="button" onClick={() => setIcon(i)} className={`rounded-lg p-1 text-xl transition hover:scale-125 ${icon === i ? "bg-white ring-2 ring-violet-500" : ""}`}>{i}</button>
            ))}
          </div>
          {error && <p className="text-sm font-bold text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setCreating(false)} className="rounded-xl px-4 py-2 font-bold text-slate-500 hover:bg-white">Annuler</button>
            <button disabled={pending || !name.trim()} className="flex-1 rounded-xl bg-violet-600 py-2 font-bold text-white transition hover:bg-violet-700 disabled:opacity-50">
              {pending ? "…" : "Créer et utiliser ✨"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

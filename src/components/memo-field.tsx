"use client";

import { useState, useTransition } from "react";
import { setMemoAction } from "@/app/app/brain-actions";

/**
 * Sous-titre d'une ligne : « ce que c'était » (chargeur iPhone, cadeau pour Léa…).
 * Un clic pour écrire, Entrée pour enregistrer, Échap pour annuler.
 */
export function MemoField({ txId, memo, onSaved, size = "md" }: { txId: string; memo: string | null; onSaved?: (memo: string | null) => void; size?: "md" | "lg" }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(memo ?? "");
  const [saved, setSaved] = useState(memo);
  const [prev, setPrev] = useState(memo);
  const [pending, startTransition] = useTransition();
  if (memo !== prev) {
    setPrev(memo);
    setSaved(memo);
    setValue(memo ?? "");
  }

  function save() {
    if ((value.trim() || null) === saved) return setEditing(false);
    startTransition(async () => {
      const next = await setMemoAction(txId, value);
      setSaved(next);
      setEditing(false);
      onSaved?.(next);
    });
  }

  const text = size === "lg" ? "text-base" : "text-sm";
  if (editing) {
    return (
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="w-full">
        <input
          autoFocus
          value={value}
          disabled={pending}
          onChange={(e) => setValue(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") { setValue(saved ?? ""); setEditing(false); } }}
          placeholder="C'était quoi ? (ex : chargeur iPhone, cadeau pour Léa)"
          maxLength={120}
          className={`w-full rounded-xl border-2 border-violet-200 px-3 py-1 ${text} outline-none focus:border-violet-500`}
        />
      </form>
    );
  }
  return saved ? (
    <button type="button" onClick={() => setEditing(true)} title="Modifier la précision" className={`max-w-full truncate text-left ${text} font-semibold text-violet-700 hover:underline`}>
      📝 {saved}
    </button>
  ) : (
    <button type="button" onClick={() => setEditing(true)} className={`${text} font-bold text-slate-400 hover:text-violet-600`}>
      + Préciser ce que c&apos;était
    </button>
  );
}

"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteAccountAction } from "./actions";

export function DeleteAccountButton({ id, lines }: { id: string; lines: number }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!confirm) {
    return (
      <button onClick={() => setConfirm(true)} className="rounded-full p-1.5 text-slate-300 transition hover:bg-red-50 hover:text-red-500" title="Supprimer ce compte" aria-label="Supprimer ce compte">
        <Trash2 className="h-4 w-4" />
      </button>
    );
  }
  return (
    <span className="animate-pop flex items-center gap-1 text-xs font-bold">
      <button onClick={() => setConfirm(false)} className="rounded-full px-2 py-1 text-slate-500 hover:bg-slate-100">Annuler</button>
      <button
        onClick={() => startTransition(async () => { await deleteAccountAction(id); })}
        disabled={pending}
        className="rounded-full bg-red-600 px-3 py-1 text-white hover:bg-red-700 disabled:opacity-50"
      >
        {pending ? "…" : `Supprimer avec ${lines} ligne${lines > 1 ? "s" : ""}`}
      </button>
    </span>
  );
}

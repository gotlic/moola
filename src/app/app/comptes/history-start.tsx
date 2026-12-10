"use client";

import { useState, useTransition } from "react";
import { previewHistoryStartAction, setHistoryStartAction } from "./actions";

const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Date de départ commune à tous les comptes : rien d'antérieur n'est gardé ni importé. */
export function HistoryStart({ current }: { current: string | null }) {
  const [value, setValue] = useState(current ?? "");
  const [toDelete, setToDelete] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const changed = value !== (current ?? "");

  const onChange = (v: string) => {
    setValue(v);
    setMsg(null);
    setToDelete(null);
    if (v) startTransition(async () => setToDelete(await previewHistoryStartAction(v)));
  };
  const save = () =>
    startTransition(async () => {
      const { deleted } = await setHistoryStartAction(value || null);
      setToDelete(null);
      setMsg(value ? `C'est noté : Moola démarre le ${fmt(value)}${deleted ? `, ${deleted} lignes effacées` : ""} ✨` : "Plus de date de départ : tout l'historique sera importé.");
    });

  return (
    <section className="rounded-3xl bg-white p-6 shadow">
      <h2 className="text-xl font-black">📅 Moola commence le…</h2>
      <p className="mt-1 text-sm text-slate-500">
        Pour tous tes comptes : les lignes plus anciennes sont effacées et ne seront plus importées (synchro ou CSV).
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="rounded-2xl border-2 border-slate-200 px-3 py-2 font-bold focus:border-violet-400 focus:outline-none"
        />
        {current && (
          <button onClick={() => onChange("")} className="rounded-full px-3 py-2 text-sm font-bold text-slate-500 hover:bg-slate-100">
            Tout garder
          </button>
        )}
        {changed && (
          <button
            onClick={save}
            disabled={pending}
            className={`rounded-full px-4 py-2 text-sm font-bold text-white disabled:opacity-50 ${toDelete ? "bg-red-600 hover:bg-red-700" : "bg-violet-600 hover:bg-violet-700"}`}
          >
            {pending ? "…" : toDelete ? `Valider et effacer ${toDelete} ligne${toDelete > 1 ? "s" : ""}` : "Valider"}
          </button>
        )}
      </div>
      {!changed && current && !msg && <p className="mt-2 text-sm font-bold text-violet-700">Rien avant le {fmt(current)}.</p>}
      {msg && <p className="animate-pop mt-2 text-sm font-bold text-green-700">{msg}</p>}
    </section>
  );
}

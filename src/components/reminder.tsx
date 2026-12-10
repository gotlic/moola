"use client";

import { Bell } from "lucide-react";
import { useState, useTransition } from "react";
import { completeReminderAction, removeReminderAction, setReminderAction } from "@/app/app/brain-actions";
import { DUE_PRESETS, REMINDER_PRESETS, formatDue, inDays, isLate, looksLikeBankFee } from "@/lib/reminder-presets";

type R = { reminderNote: string | null; reminderDue: string | null; reminderDoneAt: Date | string | null };

/** Petit badge sur une ligne qui a un rappel ouvert. */
export function ReminderBadge({ r }: { r: R }) {
  if (!r.reminderNote || r.reminderDoneAt) return null;
  const late = isLate(r.reminderDue);
  return (
    <span
      title={r.reminderNote}
      className={`inline-flex max-w-[20rem] shrink-0 items-center gap-1 truncate rounded-full px-2 py-0.5 text-xs font-bold ${late ? "bg-red-100 text-red-700" : "bg-sky-100 text-sky-700"}`}
    >
      🔔 <span className="truncate">{r.reminderNote}</span>
      {r.reminderDue && <span className="shrink-0">· {late ? "en retard" : formatDue(r.reminderDue)}</span>}
    </span>
  );
}

/**
 * Bloc « 🔔 Me le rappeler » : une note en un clic (préréglages), une échéance facultative.
 * Un rappel sur un débit se solde tout seul quand le même montant revient en crédit.
 */
export function ReminderPanel({
  txId,
  rawLabel,
  amountCents,
  r,
  startOpen = false,
  onDone,
}: {
  txId: string;
  rawLabel: string;
  amountCents: number;
  r: R;
  startOpen?: boolean;
  onDone?: (msg: string, next: R) => void;
}) {
  const fee = looksLikeBankFee(rawLabel, amountCents);
  const [editing, setEditing] = useState(startOpen);
  const [note, setNote] = useState(r.reminderNote ?? (fee ? REMINDER_PRESETS[0].text : ""));
  const [due, setDue] = useState<string | null>(r.reminderDue ?? (fee ? inDays(14) : null));
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<void>, msg: string, next: R) =>
    startTransition(async () => {
      await fn();
      setEditing(false);
      onDone?.(msg, next);
    });

  if (r.reminderNote && r.reminderDoneAt && !editing) {
    return (
      <p className="rounded-2xl bg-green-50 px-4 py-3 text-sm font-bold text-green-700">
        ✅ Rappel réglé : {r.reminderNote}
      </p>
    );
  }

  if (r.reminderNote && !editing) {
    const late = isLate(r.reminderDue);
    return (
      <div className={`space-y-2 rounded-2xl p-4 ${late ? "bg-red-50" : "bg-sky-50"}`}>
        <p className={`font-bold ${late ? "text-red-800" : "text-sky-900"}`}>
          🔔 {r.reminderNote}
          {r.reminderDue && <span className="font-normal"> · {late ? `en retard depuis le ${formatDue(r.reminderDue)}` : `d'ici le ${formatDue(r.reminderDue)}`}</span>}
        </p>
        <p className="text-xs text-slate-500">Si le même montant revient en crédit sur ce compte, je le coche tout seul.</p>
        <div className="flex flex-wrap gap-2">
          <button disabled={pending} onClick={() => run(() => completeReminderAction(txId), "✅ Rappel réglé", { ...r, reminderDoneAt: new Date() })} className="rounded-xl bg-green-600 px-3 py-2 text-sm font-bold text-white transition hover:bg-green-700 disabled:opacity-50">
            C&apos;est réglé ✅
          </button>
          <button disabled={pending} onClick={() => setEditing(true)} className="rounded-xl px-3 py-2 text-sm font-bold text-slate-600 hover:bg-white">Modifier</button>
          <button disabled={pending} onClick={() => run(() => removeReminderAction(txId), "🔕 Rappel retiré", { reminderNote: null, reminderDue: null, reminderDoneAt: null })} className="rounded-xl px-3 py-2 text-sm font-bold text-slate-400 hover:bg-white">Retirer</button>
        </div>
      </div>
    );
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={`flex w-full items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 font-bold transition ${fee ? "border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100" : "border-slate-200 text-slate-600 hover:border-sky-300 hover:bg-sky-50"}`}
      >
        <Bell className="h-4 w-4" /> Me le rappeler
        {fee && <span className="font-normal text-sky-600">· frais bancaires, à faire annuler ?</span>}
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (note.trim()) run(() => setReminderAction(txId, note, due), "🔔 C'est noté, je te le rappellerai", { reminderNote: note.trim(), reminderDue: due, reminderDoneAt: null }); }}
      onKeyDown={(e) => e.stopPropagation()}
      className="animate-pop space-y-3 rounded-2xl bg-sky-50 p-4"
    >
      <p className="font-bold text-sky-900">🔔 Me le rappeler</p>
      <div className="flex flex-wrap gap-2">
        {REMINDER_PRESETS.map((p) => (
          <button key={p.text} type="button" onClick={() => setNote(p.text)} className={`rounded-full px-3 py-1 text-sm font-bold transition ${note === p.text ? "bg-sky-600 text-white" : "bg-white text-slate-600 hover:bg-sky-100"}`}>
            {p.icon} {p.text}
          </button>
        ))}
      </div>
      <input
        autoFocus
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Quoi ? (ex : appeler la banque)"
        maxLength={200}
        className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 outline-none focus:border-sky-500"
      />
      <div className="flex flex-wrap items-center gap-2">
        {DUE_PRESETS.map((p) => {
          const value = p.days === null ? null : inDays(p.days);
          return (
            <button key={p.label} type="button" onClick={() => setDue(value)} className={`rounded-full px-3 py-1 text-sm font-bold transition ${due === value ? "bg-sky-600 text-white" : "bg-white text-slate-600 hover:bg-sky-100"}`}>
              {p.label}
            </button>
          );
        })}
        <input type="date" value={due ?? ""} onChange={(e) => setDue(e.target.value || null)} className="rounded-xl border-2 border-sky-100 bg-white px-2 py-1 text-sm" aria-label="Échéance" />
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => setEditing(false)} className="rounded-xl px-3 py-2 font-bold text-slate-500 hover:bg-white">Annuler</button>
        <button disabled={pending || !note.trim()} className="flex-1 rounded-xl bg-sky-600 py-2 font-bold text-white transition hover:bg-sky-700 disabled:opacity-50">Enregistrer le rappel</button>
      </div>
    </form>
  );
}

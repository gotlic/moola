"use client";

import { Pencil, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { CategoryGrid, type Cat } from "@/components/category-grid";
import { formatCents, formatDay } from "@/lib/format";
import { classifyAction, renameTxPayeeAction } from "../brain-actions";

type Line = {
  id: string;
  bookingDate: string;
  amountCents: number;
  rawLabel: string;
  payeeName: string | null;
  payeeIcon: string | null;
  categoryId: string | null;
  categorySource: "manual" | "rule" | "payee" | null;
  categoryIcon: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  accountName: string;
  accountIcon: string;
};

const SOURCE = { manual: "rangée par toi", rule: "rangée par une règle", payee: "rangée automatiquement" };

export function LineList({ lines, categories }: { lines: Line[]; categories: Cat[] }) {
  const [open, setOpen] = useState<Line | null>(null);
  const [name, setName] = useState("");
  const [editName, setEditName] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const days = new Map<string, Line[]>();
  for (const l of lines) days.set(l.bookingDate, [...(days.get(l.bookingDate) ?? []), l]);

  function pick(c: Cat) {
    if (!open) return;
    const l = open;
    startTransition(async () => {
      const res = await classifyAction(l.id, c.id);
      setOpen(null);
      setMsg(res.similar.length ? `${c.icon} Rangé, avec ${res.similar.length} ligne(s) similaire(s) ✨` : `${c.icon} Rangé ! Je retiens pour ${l.payeeName ?? "ce tiers"}.`);
      setTimeout(() => setMsg(null), 2500);
    });
  }

  function rename() {
    if (!open || !name.trim()) return setEditName(false);
    const l = open;
    startTransition(async () => {
      const p = await renameTxPayeeAction(l.id, name);
      setOpen({ ...l, payeeName: p.name });
      setEditName(false);
    });
  }

  return (
    <>
      {msg && <div className="animate-pop fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-slate-900 px-5 py-3 font-bold text-white shadow-2xl">{msg}</div>}
      {[...days.entries()].map(([day, items]) => (
        <section key={day} className="space-y-2">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="font-bold capitalize text-slate-600">{formatDay(day)}</h2>
            <span className="text-sm text-slate-400">{formatCents(items.reduce((s, l) => s + l.amountCents, 0))}</span>
          </div>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl bg-white shadow">
            {items.map((l) => (
              <li key={l.id}>
                <button
                  onClick={() => { setOpen(l); setEditName(false); }}
                  className="flex w-full items-center gap-3 p-3 text-left transition hover:bg-violet-50/50"
                >
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl"
                    style={{ backgroundColor: l.categoryColor ?? "#fef3c7" }}
                    title={l.categoryName ?? "À trier"}
                  >
                    {l.categoryIcon ?? "❔"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{l.payeeIcon ? `${l.payeeIcon} ` : ""}{l.payeeName ?? l.rawLabel}</p>
                    <p className="truncate text-xs text-slate-400">{l.accountIcon} {l.accountName} · {l.rawLabel}</p>
                  </div>
                  <span className={`shrink-0 font-black ${l.amountCents > 0 ? "text-green-600" : "text-slate-800"}`}>
                    {l.amountCents > 0 ? "+" : ""}{formatCents(l.amountCents)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center" onClick={() => setOpen(null)}>
          <div onClick={(e) => e.stopPropagation()} className="animate-pop max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {editName ? (
                  <form onSubmit={(e) => { e.preventDefault(); rename(); }}>
                    <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onBlur={rename} className="w-full rounded-xl border-2 border-violet-200 px-3 py-1 text-xl font-black outline-none focus:border-violet-500" />
                  </form>
                ) : (
                  <button onClick={() => { setName(open.payeeName ?? ""); setEditName(true); }} className="group flex items-center gap-2 text-xl font-black">
                    {open.payeeName ?? open.rawLabel}
                    <Pencil className="h-4 w-4 text-slate-300 group-hover:text-violet-500" />
                  </button>
                )}
                <p className="text-sm text-slate-400">{open.rawLabel}</p>
                <p className="text-sm capitalize text-slate-500">{formatDay(open.bookingDate)} · {formatCents(open.amountCents)}</p>
                {open.categorySource && <p className="mt-1 text-xs text-violet-600">{open.categoryIcon} {open.categoryName}, {SOURCE[open.categorySource]}</p>}
              </div>
              <button onClick={() => setOpen(null)} className="rounded-full p-1 hover:bg-slate-100" aria-label="Fermer"><X className="h-5 w-5" /></button>
            </div>
            <CategoryGrid categories={categories} onPick={pick} highlight={open.categoryId} disabled={pending} />
            <Link
              href={`/app/regles?nouvelle=1&libelle=${encodeURIComponent((open.payeeName ?? "").split(" ")[0])}`}
              className="block text-center text-sm font-bold text-violet-600 hover:underline"
            >
              ⚙️ Créer une règle à partir de cette ligne
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

"use client";

import { Search } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import type { Bank } from "@/lib/banking/types";
import { connectBank } from "./actions";

const FAVORITES = ["crédit mutuel", "credit mutuel", "boursobank", "boursorama", "sumeria", "lydia"];

export function BankPicker({ banks }: { banks: Bank[] }) {
  const [q, setQ] = useState("");
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState<string | null>(null);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = needle ? banks.filter((b) => b.name.toLowerCase().includes(needle)) : banks;
    const fav = (b: Bank) => FAVORITES.some((f) => b.name.toLowerCase().startsWith(f));
    return [...filtered].sort((a, b) => Number(fav(b)) - Number(fav(a)) || a.name.localeCompare(b.name)).slice(0, 30);
  }, [banks, q]);

  return (
    <div className="mt-3 space-y-3">
      <label className="flex items-center gap-2 rounded-xl border-2 border-violet-100 px-3 focus-within:border-violet-500">
        <Search className="h-4 w-4 text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cherche ta banque…" className="w-full py-2 outline-none" />
      </label>
      <div className="max-h-72 space-y-1 overflow-y-auto">
        {list.map((b) => (
          <button
            key={b.name}
            disabled={pending}
            onClick={() => {
              setChosen(b.name);
              startTransition(() => connectBank(b.name, b.country, b.maxConsentDays));
            }}
            className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-violet-50 disabled:opacity-50"
          >
            {b.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.logo} alt="" className="h-8 w-8 rounded-lg object-contain" />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100">🏦</span>
            )}
            <span className="flex-1 font-bold">{b.name}</span>
            {pending && chosen === b.name && <span className="text-sm text-violet-600">Redirection…</span>}
          </button>
        ))}
        {list.length === 0 && <p className="p-2 text-slate-500">Aucune banque trouvée 🤔</p>}
      </div>
      <p className="text-xs text-slate-400">
        Tu vas être redirigé vers ta banque pour donner ton accord (lecture seule). Moola ne voit jamais tes identifiants.
      </p>
    </div>
  );
}

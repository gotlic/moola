import Link from "next/link";
import { listTransactions } from "@/data/banking";
import { formatCents, formatDay } from "@/lib/format";
import { requireUser } from "@/lib/session";

export default async function LignesPage() {
  const user = await requireUser();
  const lines = await listTransactions(user.id, 300);

  const days = new Map<string, typeof lines>();
  for (const l of lines) days.set(l.bookingDate, [...(days.get(l.bookingDate) ?? []), l]);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-black">Mes lignes 🧾</h1>
      {lines.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-violet-200 p-10 text-center">
          <p className="text-6xl">📭</p>
          <p className="mt-3 text-lg font-bold">Rien à afficher pour l&apos;instant</p>
          <Link href="/app/comptes" className="mt-4 inline-block rounded-2xl bg-violet-600 px-5 py-3 font-bold text-white">
            Ajouter un compte
          </Link>
        </div>
      ) : (
        [...days.entries()].map(([day, items]) => {
          const total = items.reduce((s, l) => s + l.amountCents, 0);
          return (
            <section key={day} className="space-y-2">
              <div className="flex items-baseline justify-between px-1">
                <h2 className="font-bold capitalize text-slate-600">{formatDay(day)}</h2>
                <span className="text-sm text-slate-400">{formatCents(total)}</span>
              </div>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl bg-white shadow">
                {items.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 p-3 transition hover:bg-violet-50/50">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl"
                      style={{ backgroundColor: l.categoryColor ?? "#f1f5f9" }}
                      title={l.categoryName ?? "À classer"}
                    >
                      {l.categoryIcon ?? "❔"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{l.counterparty ?? l.rawLabel}</p>
                      <p className="truncate text-xs text-slate-400">
                        {l.accountIcon} {l.accountName}
                        {l.counterparty ? ` · ${l.rawLabel}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 font-black ${l.amountCents > 0 ? "text-green-600" : "text-slate-800"}`}>
                      {l.amountCents > 0 ? "+" : ""}
                      {formatCents(l.amountCents)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}

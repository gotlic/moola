import Link from "next/link";
import { listAccounts, listTransactions } from "@/data/banking";
import { listCategories } from "@/data/categories";
import { formatCents } from "@/lib/format";
import { requireUser } from "@/lib/session";

export default async function Dashboard() {
  const user = await requireUser();
  const [categories, accounts, recent] = await Promise.all([
    listCategories(user.id),
    listAccounts(user.id),
    listTransactions(user.id, 5),
  ]);
  const total = accounts.reduce((s, a) => s + (a.balanceCents ?? 0), 0);

  return (
    <div className="space-y-6">
      <h1 className="animate-pop text-3xl font-black">Salut {user.name} 👋</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/app/comptes" className="rounded-3xl bg-gradient-to-br from-violet-600 to-fuchsia-500 p-6 text-white shadow-xl shadow-violet-200 transition hover:-translate-y-1">
          <p className="text-5xl">🏦</p>
          {accounts.length === 0 ? (
            <>
              <h2 className="mt-3 text-xl font-black">Connecte ta banque</h2>
              <p className="mt-1 text-white/80">Tes lignes arriveront ici toutes seules.</p>
            </>
          ) : (
            <>
              <h2 className="mt-3 text-3xl font-black">{formatCents(total)}</h2>
              <p className="mt-1 text-white/80">sur {accounts.length} compte{accounts.length > 1 ? "s" : ""}</p>
            </>
          )}
        </Link>
        <Link href="/app/categories" className="rounded-3xl bg-white p-6 shadow transition hover:-translate-y-1 hover:shadow-lg">
          <p className="text-5xl">🗂️</p>
          <h2 className="mt-3 text-xl font-black">{categories.length} catégories prêtes</h2>
          <div className="mt-2 flex flex-wrap gap-1 text-2xl">
            {categories.slice(0, 10).map((c) => <span key={c.id}>{c.icon}</span>)}
          </div>
        </Link>
      </div>
      {recent.length > 0 && (
        <Link href="/app/lignes" className="block rounded-3xl bg-white p-6 shadow transition hover:shadow-lg">
          <h2 className="text-xl font-black">Dernières lignes 🧾</h2>
          <ul className="mt-3 space-y-2">
            {recent.map((l) => (
              <li key={l.id} className="flex justify-between gap-3">
                <span className="truncate">{l.categoryIcon ?? "❔"} {l.counterparty ?? l.rawLabel}</span>
                <span className={`shrink-0 font-bold ${l.amountCents > 0 ? "text-green-600" : ""}`}>{formatCents(l.amountCents)}</span>
              </li>
            ))}
          </ul>
        </Link>
      )}
    </div>
  );
}

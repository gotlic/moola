import Link from "next/link";
import { listAccounts, listTransactions } from "@/data/banking";
import { listCategories } from "@/data/categories";
import { countAlerts } from "@/data/alerts";
import { countReminders } from "@/data/reminders";
import { countToSort } from "@/data/brain";
import { formatCents } from "@/lib/format";
import { requireUser } from "@/lib/session";

export default async function Dashboard() {
  const user = await requireUser();
  const [categories, accounts, recent, toSort, alertCount, reminderCount] = await Promise.all([
    listCategories(user.id),
    listAccounts(user.id),
    listTransactions(user.id, { limit: 5 }),
    countToSort(user.id),
    countAlerts(user.id),
    countReminders(user.id),
  ]);
  const total = accounts.reduce((s, a) => s + (a.balanceCents ?? 0), 0);

  return (
    <div className="space-y-6">
      <h1 className="animate-pop text-3xl font-black">Salut {user.name} 👋</h1>
      {toSort > 0 && (
        <Link href="/app/trier" className="animate-pop flex items-center gap-4 rounded-3xl bg-gradient-to-r from-amber-400 to-orange-500 p-5 text-white shadow-xl shadow-orange-100 transition hover:-translate-y-1">
          <span className="text-5xl">📥</span>
          <div className="flex-1">
            <p className="text-xl font-black">{toSort} ligne{toSort > 1 ? "s" : ""} à trier</p>
            <p className="text-white/90">Moola a déjà des idées pour toi, ça prend 2 minutes 😉</p>
          </div>
          <span className="text-2xl font-black">→</span>
        </Link>
      )}
      {alertCount > 0 && (
        <Link href="/app/lignes?filtre=alertes" className="animate-pop flex items-center gap-4 rounded-3xl border-2 border-amber-200 bg-amber-50 p-5 transition hover:-translate-y-1">
          <span className="text-4xl">⚠️</span>
          <div className="flex-1">
            <p className="text-lg font-black text-amber-900">{alertCount} ligne{alertCount > 1 ? "s" : ""} à vérifier</p>
            <p className="text-amber-800">Doublons possibles, montants inhabituels ou lignes que tu as marquées.</p>
          </div>
          <span className="text-2xl font-black text-amber-700">→</span>
        </Link>
      )}
      {reminderCount.open > 0 && (
        <Link href="/app/lignes?filtre=rappels" className={`animate-pop flex items-center gap-4 rounded-3xl border-2 p-5 transition hover:-translate-y-1 ${reminderCount.late > 0 ? "border-red-200 bg-red-50" : "border-sky-200 bg-sky-50"}`}>
          <span className="text-4xl">🔔</span>
          <div className="flex-1">
            <p className={`text-lg font-black ${reminderCount.late > 0 ? "text-red-900" : "text-sky-900"}`}>
              {reminderCount.open} rappel{reminderCount.open > 1 ? "s" : ""} en cours{reminderCount.late > 0 ? `, dont ${reminderCount.late} à faire maintenant` : ""}
            </p>
            <p className="text-slate-600">Commissions à faire annuler, remboursements attendus…</p>
          </div>
          <span className="text-2xl font-black text-slate-500">→</span>
        </Link>
      )}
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
                <span className="truncate">{l.categoryIcon ?? "❔"} {l.payeeName ?? l.rawLabel}</span>
                <span className={`shrink-0 font-bold ${l.amountCents > 0 ? "text-green-600" : ""}`}>{formatCents(l.amountCents)}</span>
              </li>
            ))}
          </ul>
        </Link>
      )}
    </div>
  );
}

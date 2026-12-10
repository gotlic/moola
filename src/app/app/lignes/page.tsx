import Link from "next/link";
import { countToSort, enrichUser } from "@/data/brain";
import { listTransactions } from "@/data/banking";
import { countAlerts } from "@/data/alerts";
import { listCategories } from "@/data/categories";
import { requireUser } from "@/lib/session";
import { LineList } from "./line-list";

export default async function LignesPage({ searchParams }: PageProps<"/app/lignes">) {
  const user = await requireUser();
  const onlyAlerts = (await searchParams).filtre === "alertes";
  await enrichUser(user.id, true); // lignes importées avant l'arrivée des tiers
  const [all, categories, toSort, alertCount] = await Promise.all([
    listTransactions(user.id, 500),
    listCategories(user.id),
    countToSort(user.id),
    countAlerts(user.id),
  ]);
  const lines = onlyAlerts ? all.filter((l) => l.alertReason) : all.slice(0, 300);
  const tab = (active: boolean) =>
    `rounded-full px-4 py-2 font-bold transition ${active ? "bg-violet-600 text-white shadow" : "bg-white text-slate-600 hover:bg-violet-50"}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">Mes lignes 🧾</h1>
        {toSort > 0 && (
          <Link href="/app/trier" className="animate-pop rounded-2xl bg-violet-600 px-4 py-2 font-bold text-white shadow-lg shadow-violet-200 transition hover:scale-105">
            📥 {toSort} à trier
          </Link>
        )}
      </div>
      <div className="flex gap-2">
        <Link href="/app/lignes" className={tab(!onlyAlerts)}>Toutes</Link>
        <Link href="/app/lignes?filtre=alertes" className={tab(onlyAlerts)}>
          ⚠️ À vérifier{alertCount > 0 ? ` (${alertCount})` : ""}
        </Link>
      </div>
      {onlyAlerts && lines.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-green-200 p-10 text-center">
          <p className="text-6xl">😌</p>
          <p className="mt-3 text-lg font-bold">Rien de louche, tout est clair</p>
        </div>
      ) : lines.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-violet-200 p-10 text-center">
          <p className="text-6xl">📭</p>
          <p className="mt-3 text-lg font-bold">Rien à afficher pour l&apos;instant</p>
          <Link href="/app/comptes" className="mt-4 inline-block rounded-2xl bg-violet-600 px-5 py-3 font-bold text-white">Ajouter un compte</Link>
        </div>
      ) : (
        <LineList lines={lines} categories={categories} />
      )}
    </div>
  );
}

import Link from "next/link";
import { listCategories } from "@/data/categories";
import { requireUser } from "@/lib/session";

export default async function Dashboard() {
  const user = await requireUser();
  const categories = await listCategories(user.id);

  return (
    <div className="space-y-6">
      <h1 className="animate-pop text-3xl font-black">Salut {user.name} 👋</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-3xl bg-gradient-to-br from-violet-600 to-fuchsia-500 p-6 text-white shadow-xl shadow-violet-200">
          <p className="text-5xl">🏦</p>
          <h2 className="mt-3 text-xl font-black">Connecte ta banque</h2>
          <p className="mt-1 text-white/80">Bientôt dispo : tes lignes arriveront ici toutes seules.</p>
        </div>
        <Link href="/app/categories" className="rounded-3xl bg-white p-6 shadow transition hover:-translate-y-1 hover:shadow-lg">
          <p className="text-5xl">🗂️</p>
          <h2 className="mt-3 text-xl font-black">{categories.length} catégories prêtes</h2>
          <div className="mt-2 flex flex-wrap gap-1 text-2xl">
            {categories.slice(0, 10).map((c) => <span key={c.id}>{c.icon}</span>)}
          </div>
        </Link>
      </div>
    </div>
  );
}

import { listPayees } from "@/data/brain";
import { listCategories } from "@/data/categories";
import { requireUser } from "@/lib/session";
import { PayeesManager } from "./payees-manager";

export default async function TiersPage() {
  const user = await requireUser();
  const [payees, categories] = await Promise.all([listPayees(user.id), listCategories(user.id)]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black">Mes tiers 🏪</h1>
        <p className="text-slate-500">Créés automatiquement à partir de tes lignes. Donne-leur une catégorie et Moola rangera tout seul.</p>
      </div>
      <PayeesManager payees={payees.map((p) => ({ ...p, totalCents: Number(p.totalCents) }))} categories={categories} />
    </div>
  );
}

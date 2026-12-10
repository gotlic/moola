import { listCategories } from "@/data/categories";
import { requireUser } from "@/lib/session";
import { CategoryManager } from "./category-manager";

export default async function CategoriesPage() {
  const user = await requireUser();
  const categories = await listCategories(user.id);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black">Mes catégories 🗂️</h1>
        <p className="text-slate-500">Range tes dépenses comme tu le sens. Touche une catégorie pour la modifier.</p>
      </div>
      <CategoryManager categories={categories} />
    </div>
  );
}

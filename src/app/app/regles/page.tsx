import { listRules } from "@/data/brain";
import { listCategories } from "@/data/categories";
import { requireUser } from "@/lib/session";
import { RulesManager } from "./rules-manager";

export default async function ReglesPage({ searchParams }: PageProps<"/app/regles">) {
  const user = await requireUser();
  const sp = await searchParams;
  const [rules, categories] = await Promise.all([listRules(user.id), listCategories(user.id)]);
  const prefill = sp.nouvelle ? (typeof sp.libelle === "string" ? sp.libelle : "") : null;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black">Mes règles ⚙️</h1>
        <p className="text-slate-500">« Si … alors c&apos;est une dépense de tel type. » Moola les applique à chaque nouvelle ligne.</p>
      </div>
      <RulesManager rules={rules} categories={categories} prefill={prefill} />
    </div>
  );
}

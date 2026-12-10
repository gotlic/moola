import { z } from "zod";
import { listCategories } from "@/data/categories";
import { getOwnedAccount, listAccounts } from "@/data/banking";
import { countToSort, enrichUser, sortingQueue } from "@/data/brain";
import { AccountPicker } from "@/components/account-picker";
import { requireUser } from "@/lib/session";
import { SortingDeck } from "./sorting-deck";

export default async function TrierPage({ searchParams }: PageProps<"/app/trier">) {
  const user = await requireUser();
  const raw = (await searchParams).compte;
  const rawAccount = Array.isArray(raw) ? raw[0] : raw;
  const accountId =
    rawAccount && z.uuid().safeParse(rawAccount).success && (await getOwnedAccount(user.id, rawAccount)) ? rawAccount : undefined;
  await enrichUser(user.id, true); // lignes importées avant l'arrivée des tiers
  const [queue, total, categories, accounts] = await Promise.all([
    sortingQueue(user.id, 60, accountId),
    countToSort(user.id, accountId),
    listCategories(user.id),
    listAccounts(user.id),
  ]);
  return (
    <div className="space-y-6">
      <AccountPicker accounts={accounts} current={accountId ?? null} hrefFor={(id) => (id ? `/app/trier?compte=${id}` : "/app/trier")} />
      {/* key : changer de compte repart d'une file neuve */}
      <SortingDeck key={accountId ?? "tous"} queue={queue} total={total} categories={categories} />
    </div>
  );
}

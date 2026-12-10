import { listCategories } from "@/data/categories";
import { countToSort, enrichUser, sortingQueue } from "@/data/brain";
import { requireUser } from "@/lib/session";
import { SortingDeck } from "./sorting-deck";

export default async function TrierPage() {
  const user = await requireUser();
  await enrichUser(user.id, true); // lignes importées avant l'arrivée des tiers
  const [queue, total, categories] = await Promise.all([sortingQueue(user.id), countToSort(user.id), listCategories(user.id)]);
  return <SortingDeck queue={queue} total={total} categories={categories} />;
}

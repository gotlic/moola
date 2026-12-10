import Link from "next/link";
import { z } from "zod";
import { countToSort, enrichUser } from "@/data/brain";
import { getOwnedAccount, listAccounts, listTransactions } from "@/data/banking";
import { countAlerts } from "@/data/alerts";
import { countReminders } from "@/data/reminders";
import { listCategories } from "@/data/categories";
import { AccountPicker } from "@/components/account-picker";
import { formatCents } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { LineList } from "./line-list";
import { SearchBox } from "./search-box";

const PAGE = 300;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function LignesPage({ searchParams }: PageProps<"/app/lignes">) {
  const user = await requireUser();
  const sp = await searchParams;
  const filtre = one(sp.filtre);
  const onlyAlerts = filtre === "alertes";
  const onlyReminders = filtre === "rappels";
  const search = (one(sp.q) ?? "").slice(0, 80).trim();
  const limit = Math.min(Math.max(Number(one(sp.n)) || PAGE, PAGE), 5000);
  const rawAccount = one(sp.compte);
  // Un id inconnu ou qui n'est pas à l'utilisateur est simplement ignoré.
  const accountId =
    rawAccount && z.uuid().safeParse(rawAccount).success && (await getOwnedAccount(user.id, rawAccount)) ? rawAccount : null;

  await enrichUser(user.id, true); // lignes importées avant l'arrivée des tiers
  const [lines, accounts, categories, toSort, alertCount, reminderCount] = await Promise.all([
    listTransactions(user.id, { limit: limit + 1, accountId, onlyAlerts, onlyReminders, search }),
    listAccounts(user.id),
    listCategories(user.id),
    countToSort(user.id, accountId ?? undefined),
    countAlerts(user.id),
    countReminders(user.id),
  ]);
  const hasMore = lines.length > limit;
  const shown = hasMore ? lines.slice(0, limit) : lines;

  const current = onlyAlerts ? "alertes" : onlyReminders ? "rappels" : null;
  const href = (o: { compte?: string | null; filtre?: "alertes" | "rappels" | null; n?: number }) => {
    const p = new URLSearchParams();
    const compte = o.compte === undefined ? accountId : o.compte;
    if (compte) p.set("compte", compte);
    const f = o.filtre === undefined ? current : o.filtre;
    if (f) p.set("filtre", f);
    if (search) p.set("q", search);
    if (o.n) p.set("n", String(o.n));
    const qs = p.toString();
    return qs ? `/app/lignes?${qs}` : "/app/lignes";
  };
  const tab = (active: boolean) =>
    `rounded-full px-4 py-2 font-bold transition ${active ? "bg-violet-600 text-white shadow" : "bg-white text-slate-600 hover:bg-violet-50"}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">Mes lignes 🧾</h1>
        {toSort > 0 && (
          <Link href={accountId ? `/app/trier?compte=${accountId}` : "/app/trier"} className="animate-pop rounded-2xl bg-violet-600 px-4 py-2 font-bold text-white shadow-lg shadow-violet-200 transition hover:scale-105">
            📥 {toSort} à trier
          </Link>
        )}
      </div>
      <AccountPicker accounts={accounts} current={accountId} hrefFor={(id) => href({ compte: id })} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Link href={href({ filtre: null })} className={tab(!current)}>Toutes</Link>
          <Link href={href({ filtre: "alertes" })} className={tab(onlyAlerts)}>
            ⚠️ À vérifier{alertCount > 0 ? ` (${alertCount})` : ""}
          </Link>
          <Link href={href({ filtre: "rappels" })} className={tab(onlyReminders)}>
            🔔 Rappels{reminderCount.open > 0 ? ` (${reminderCount.open})` : ""}
          </Link>
        </div>
        <SearchBox />
      </div>
      {search && shown.length > 0 && <RecurringSummary search={search} lines={hasMore ? lines.slice(0, limit) : lines} truncated={hasMore} />}
      {search && shown.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-violet-200 p-10 text-center">
          <p className="text-6xl">🔍</p>
          <p className="mt-3 text-lg font-bold">Aucune ligne ne contient « {search} »</p>
        </div>
      ) : onlyReminders && shown.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-sky-200 p-10 text-center">
          <p className="text-6xl">🔕</p>
          <p className="mt-3 text-lg font-bold">Aucun rappel en cours</p>
          <p className="text-slate-500">Ouvre une ligne et touche « 🔔 Me le rappeler » : une commission à faire annuler, un remboursement à surveiller…</p>
        </div>
      ) : onlyAlerts && shown.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-green-200 p-10 text-center">
          <p className="text-6xl">😌</p>
          <p className="mt-3 text-lg font-bold">Rien de louche, tout est clair</p>
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-violet-200 p-10 text-center">
          <p className="text-6xl">📭</p>
          <p className="mt-3 text-lg font-bold">Rien à afficher pour l&apos;instant</p>
          <Link href="/app/comptes" className="mt-4 inline-block rounded-2xl bg-violet-600 px-5 py-3 font-bold text-white">Ajouter un compte</Link>
        </div>
      ) : (
        <>
          <LineList lines={shown} categories={categories} />
          {hasMore && (
            <div className="text-center">
              <Link href={href({ n: limit + PAGE })} scroll={false} className="inline-block rounded-2xl bg-white px-6 py-3 font-bold text-violet-700 shadow transition hover:scale-105">
                Afficher plus ↓
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Résumé d'une recherche : combien de fois, combien au total, et est-ce que ça revient chaque mois ? */
function RecurringSummary({ search, lines, truncated }: { search: string; lines: { bookingDate: string; amountCents: number }[]; truncated: boolean }) {
  const total = lines.reduce((s, l) => s + l.amountCents, 0);
  const avg = Math.round(total / lines.length);
  const months = new Set(lines.map((l) => l.bookingDate.slice(0, 7)));
  const dates = lines.map((l) => l.bookingDate).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  const [y1, m1] = first.split("-").map(Number);
  const [y2, m2] = last.split("-").map(Number);
  const span = (y2 - y1) * 12 + (m2 - m1) + 1;
  const monthly = months.size >= 3 && months.size / span >= 0.8;
  const perMonth = Math.round(total / months.size);

  const tile = "rounded-2xl bg-white p-4 shadow-sm";
  return (
    <div className="animate-pop grid gap-3 rounded-3xl bg-gradient-to-r from-violet-50 to-fuchsia-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className={tile}>
        <p className="text-sm text-slate-500">« {search} »</p>
        <p className="text-2xl font-black">{lines.length}{truncated ? "+" : ""} ligne{lines.length > 1 ? "s" : ""}</p>
      </div>
      <div className={tile}>
        <p className="text-sm text-slate-500">Total</p>
        <p className={`text-2xl font-black ${total < 0 ? "text-rose-600" : "text-emerald-600"}`}>{formatCents(total)}</p>
      </div>
      <div className={tile}>
        <p className="text-sm text-slate-500">En moyenne par ligne</p>
        <p className="text-2xl font-black">{formatCents(avg)}</p>
      </div>
      <div className={tile}>
        {monthly ? (
          <>
            <p className="text-sm text-slate-500">🔁 Revient chaque mois</p>
            <p className="text-2xl font-black">≈ {formatCents(perMonth)} / mois</p>
            <p className="text-xs text-slate-400">{months.size} mois sur {span}</p>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-500">📅 Présente</p>
            <p className="text-2xl font-black">{months.size} mois</p>
            <p className="text-xs text-slate-400">sur {span} mois</p>
          </>
        )}
      </div>
    </div>
  );
}

import { fillBankLogos, listAccounts } from "@/data/banking";
import { BankLogo } from "@/components/bank-logo";
import { getProvider } from "@/lib/banking";
import type { Bank } from "@/lib/banking/types";
import { formatCents, maskIban } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { BankPicker } from "./bank-picker";
import { CsvImport } from "./csv-import";
import { DeleteAccountButton } from "./delete-account-button";
import { HistoryStart } from "./history-start";
import { getHistoryStart } from "@/data/history";
import { SyncButton } from "./sync-button";

const BANNERS: Record<string, { text: string; tone: string }> = {
  ok: { text: "Banque connectée ! Tes lignes arrivent 🎉", tone: "bg-green-50 text-green-700" },
  cancelled: { text: "Connexion annulée. Tu pourras réessayer quand tu veux.", tone: "bg-amber-50 text-amber-700" },
  error: { text: "La connexion à la banque a échoué 😕 Réessaie dans un instant.", tone: "bg-red-50 text-red-700" },
};

export default async function ComptesPage({ searchParams }: PageProps<"/app/comptes">) {
  const user = await requireUser();
  const { bank: bankStatus, added } = await searchParams;
  let accounts = await listAccounts(user.id);
  const historyStart = await getHistoryStart(user.id);
  const provider = getProvider();
  let banks: Bank[] = [];
  let banksError = false;
  if (provider) {
    try {
      banks = await provider.listBanks("FR");
      // Les comptes sans logo récupèrent le logo officiel de leur banque.
      if (accounts.some((a) => !a.logo) && (await fillBankLogos(user.id, banks)) > 0) accounts = await listAccounts(user.id);
    } catch {
      banksError = true;
    }
  }
  const banner = typeof bankStatus === "string" ? BANNERS[bankStatus] : undefined;
  const total = accounts.reduce((s, a) => s + (a.balanceCents ?? 0), 0);
  const hasBalance = accounts.some((a) => a.balanceCents !== null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">Mes comptes 🏦</h1>
          {hasBalance && <p className="text-slate-500">Total : <b className="text-slate-800">{formatCents(total)}</b></p>}
        </div>
        {provider && accounts.some((a) => a.connectionId) && <SyncButton />}
      </div>

      {banner && (
        <p className={`animate-pop rounded-2xl p-4 font-bold ${banner.tone}`}>
          {banner.text}
          {bankStatus === "ok" && added ? ` (${added} lignes)` : ""}
        </p>
      )}

      {accounts.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-violet-200 p-10 text-center">
          <p className="text-6xl">🐷</p>
          <p className="mt-3 text-lg font-bold">Aucun compte pour l&apos;instant</p>
          <p className="text-slate-500">Connecte ta banque ou importe un relevé CSV pour commencer.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {accounts.map((a, i) => {
            const expired = a.connectionStatus === "expired";
            return (
              <div key={a.id} style={{ animationDelay: `${i * 40}ms` }} className="animate-pop rounded-3xl bg-white p-5 shadow">
                <div className="flex items-start gap-3">
                  <BankLogo logo={a.logo} icon={a.icon} bankName={a.bankName} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-black">{a.name}</p>
                    <p className="text-sm text-slate-500">{a.bankName}{maskIban(a.iban) ? ` · ${maskIban(a.iban)}` : ""}</p>
                  </div>
                  {a.balanceCents !== null && (
                    <p className={`text-lg font-black ${a.balanceCents < 0 ? "text-red-600" : "text-slate-800"}`}>{formatCents(a.balanceCents)}</p>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="rounded-full bg-slate-100 px-2 py-1">{a.lineCount} lignes</span>
                  {a.connectionId ? (
                    <span className={`rounded-full px-2 py-1 ${expired ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}>
                      {expired ? "⏰ Accord expiré, reconnecte la banque" : "🔄 Synchro auto"}
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-1">📄 Import CSV</span>
                  )}
                  {a.lastError && <span className="rounded-full bg-red-100 px-2 py-1 text-red-700" title={a.lastError}>⚠️ Erreur de synchro</span>}
                  <span className="ml-auto"><DeleteAccountButton id={a.id} lines={a.lineCount} /></span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {accounts.length > 0 && <HistoryStart current={historyStart} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl bg-white p-6 shadow">
          <h2 className="text-xl font-black">🔌 Connecter une banque</h2>
          {!provider ? (
            <p className="mt-2 text-slate-500">Le connecteur Enable Banking n&apos;est pas encore configuré sur ce serveur.</p>
          ) : banksError ? (
            <p className="mt-2 text-red-600">Impossible de récupérer la liste des banques pour l&apos;instant.</p>
          ) : (
            <BankPicker banks={banks} />
          )}
        </section>
        <section className="rounded-3xl bg-white p-6 shadow">
          <h2 className="text-xl font-black">📄 Importer un relevé CSV</h2>
          <p className="mt-1 text-sm text-slate-500">Pratique pour récupérer l&apos;historique ancien. Les doublons sont ignorés.</p>
          <CsvImport accounts={accounts.map((a) => ({ id: a.id, label: `${a.icon} ${a.name} (${a.bankName})` }))} />
        </section>
      </div>
    </div>
  );
}

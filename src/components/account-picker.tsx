import Link from "next/link";
import { BankLogo } from "./bank-logo";

type Acc = { id: string; name: string; bankName: string; icon: string; logo: string | null };

/** Barre de pastilles « Tous / compte 1 / compte 2 » pilotée par ?compte=<id>. */
export function AccountPicker({
  accounts,
  current,
  hrefFor,
}: {
  accounts: Acc[];
  current: string | null;
  hrefFor: (accountId: string | null) => string;
}) {
  if (accounts.length < 2) return null;
  const pill = (active: boolean) =>
    `flex items-center gap-2 rounded-2xl border-2 px-4 py-2 transition ${
      active ? "border-violet-600 bg-violet-600 text-white shadow-lg shadow-violet-200" : "border-transparent bg-white text-slate-700 hover:border-violet-200"
    }`;
  return (
    <nav aria-label="Choisir un compte" className="flex flex-wrap gap-2">
      <Link href={hrefFor(null)} className={pill(!current)}>
        <span className="text-xl">🏦</span>
        <span className="font-bold">Tous les comptes</span>
      </Link>
      {accounts.map((a) => (
        <Link key={a.id} href={hrefFor(a.id)} className={pill(current === a.id)}>
          <BankLogo logo={a.logo} icon={a.icon} bankName={a.bankName} />
          <span className="text-left leading-tight">
            <span className="block font-bold">{a.name}</span>
            {a.bankName && <span className={`block text-xs ${current === a.id ? "text-white/80" : "text-slate-400"}`}>{a.bankName}</span>}
          </span>
        </Link>
      ))}
    </nav>
  );
}

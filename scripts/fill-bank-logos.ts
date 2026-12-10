// Complète le logo officiel des comptes de tous les utilisateurs (à lancer après une mise à jour).
import { isNull } from "drizzle-orm";
import { db } from "@/db";
import { bankAccount } from "@/db/schema";
import { fillBankLogos } from "@/data/banking";
import { getProvider } from "@/lib/banking";

async function main() {
  const provider = getProvider();
  if (!provider) throw new Error("Enable Banking n'est pas configuré (.env)");
  const banks = await provider.listBanks("FR");
  const users = [...new Set((await db.select({ u: bankAccount.userId }).from(bankAccount).where(isNull(bankAccount.logo))).map((r) => r.u))];
  let n = 0;
  for (const u of users) n += await fillBankLogos(u, banks);
  const left = await db.select({ bankName: bankAccount.bankName }).from(bankAccount).where(isNull(bankAccount.logo));
  console.log(`${n} compte(s) mis à jour.${left.length ? ` Sans logo : ${[...new Set(left.map((l) => l.bankName))].join(", ")}` : ""}`);
}
main().then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });

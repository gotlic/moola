import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync, randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { bankAccount, bankConnection, transaction, user } from "@/db/schema";
import * as banking from "@/data/banking";
import { makeJwt, mapTransaction } from "@/lib/banking/enablebanking";
import type { BankProvider, ProviderTransaction } from "@/lib/banking/types";

const alice = `test-alice-${randomUUID()}`;
const bob = `test-bob-${randomUUID()}`;
after(async () => {
  await db.delete(user).where(inArray(user.id, [alice, bob]));
  process.exit(0);
});

test("JWT Enable Banking signé RS256 avec le bon en-tête", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwt = makeJwt("app-123", privateKey.export({ type: "pkcs8", format: "pem" }).toString(), 1000);
  const [h, p, sig] = jwt.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(h, "base64url").toString()), { typ: "JWT", alg: "RS256", kid: "app-123" });
  assert.deepEqual(JSON.parse(Buffer.from(p, "base64url").toString()), {
    iss: "enablebanking.com", aud: "api.enablebanking.com", iat: 1000, exp: 4600,
  });
  const v = createVerify("RSA-SHA256");
  v.update(`${h}.${p}`);
  assert.ok(v.verify(publicKey, Buffer.from(sig, "base64url")));
});

test("conversion d'une transaction Enable Banking", () => {
  assert.deepEqual(
    mapTransaction({
      entry_reference: "E1",
      transaction_amount: { amount: "45.90", currency: "EUR" },
      credit_debit_indicator: "DBIT",
      booking_date: "2026-12-02",
      remittance_information: ["CB CARREFOUR", " 01/12"],
      creditor: { name: "CARREFOUR MARKET" },
    }),
    { externalRef: "E1", bookingDate: "2026-12-02", amountCents: -4590, currency: "EUR", rawLabel: "CB CARREFOUR 01/12", counterparty: "CARREFOUR MARKET" },
  );
});

test("clés de dédoublonnage : deux lignes identiques le même jour restent distinctes", () => {
  const l = { bookingDate: "2026-12-01", amountCents: -250, rawLabel: "CAFE" };
  const keys = banking.dedupKeys([l, { ...l, rawLabel: " cafe " }, { ...l, externalRef: "X" }]);
  assert.equal(keys.length, 3);
  assert.notEqual(keys[0], keys[1]);
  assert.equal(keys[2], "ref:X");
});

test("synchro de bout en bout avec un faux fournisseur, sans doublons ni fuite", async () => {
  await db.insert(user).values([
    { id: alice, name: "Alice", email: `${alice}@test.dev` },
    { id: bob, name: "Bob", email: `${bob}@test.dev` },
  ]);
  const lines: ProviderTransaction[] = [
    { externalRef: "T1", bookingDate: "2026-12-01", amountCents: -1200, currency: "EUR", rawLabel: "UBER" },
    { externalRef: "T2", bookingDate: "2026-12-02", amountCents: 250000, currency: "EUR", rawLabel: "SALAIRE" },
  ];
  const fake: BankProvider = {
    id: "fake",
    listBanks: async () => [],
    startAuth: async () => ({ url: "" }),
    completeAuth: async () => ({ sessionId: "s", validUntil: new Date(Date.now() + 86400_000), accounts: [] }),
    getBalanceCents: async () => 123456,
    getTransactions: async () => lines,
  };

  await banking.createPendingConnection(alice, "fake", "Banque Test", "FR", `st-${alice}`);
  assert.equal(await banking.findPendingConnection(bob, `st-${alice}`), null, "Bob ne peut pas reprendre le parcours d'Alice");
  const conn = (await banking.findPendingConnection(alice, `st-${alice}`))!;
  await banking.activateConnection(alice, conn.id, "sess", new Date(Date.now() + 86400_000), "Banque Test", [
    { externalId: `ext-${alice}`, name: "Compte courant", currency: "EUR" },
  ]);

  assert.equal(await banking.syncUser(alice, fake), 2);
  assert.equal(await banking.syncUser(alice, fake), 0, "deuxième synchro : rien de nouveau");
  assert.equal(await banking.syncUser(bob, fake), 0, "Bob n'a aucune connexion");

  const [acc] = await db.select().from(bankAccount).where(eq(bankAccount.userId, alice));
  assert.equal(acc.balanceCents, 123456);
  assert.equal((await banking.listTransactions(alice)).length, 2);
  assert.equal((await banking.listTransactions(bob)).length, 0);
  assert.equal(await banking.getOwnedAccount(bob, acc.id), null);

  const [c] = await db.select().from(bankConnection).where(eq(bankConnection.id, conn.id));
  assert.equal(c.authState, null, "le jeton d'autorisation est consommé");
  assert.equal((await db.select().from(transaction).where(eq(transaction.userId, alice))).length, 2);
});

test("suppression d'un compte : lignes, connexion et tiers orphelins partent, rien chez les autres", async () => {
  const acc = await banking.createManualAccount(alice, "À supprimer", "Test", "🏦");
  await banking.insertLines(alice, acc, [{ bookingDate: "2026-12-01", amountCents: -100, rawLabel: "CB TIERS UNIQUE XYZ" }], "csv");
  assert.equal(await banking.deleteAccount(bob, acc), false, "Bob ne peut pas supprimer");
  assert.equal(await banking.deleteAccount(alice, acc), true);
  assert.equal(await banking.getOwnedAccount(alice, acc), null);
  assert.equal((await banking.listTransactions(alice)).filter((t) => t.rawLabel.includes("XYZ")).length, 0);
});

test("filtre par compte et recherche : littérale, insensible à la casse, sans fuite", async () => {
  const a1 = await banking.createManualAccount(alice, "Courant", "Test", "🏦");
  const a2 = await banking.createManualAccount(alice, "Joint", "Test", "💳");
  await banking.insertLines(alice, a1, [
    { bookingDate: "2026-11-05", amountCents: -1399, rawLabel: "PRLV NETFLIX.COM" },
    { bookingDate: "2026-11-06", amountCents: -500, rawLabel: "REMISE 100% OFFERTE" },
  ], "csv");
  await banking.insertLines(alice, a2, [{ bookingDate: "2026-12-05", amountCents: -1399, rawLabel: "PRLV NETFLIX.COM" }], "csv");
  await banking.insertLines(bob, await banking.createManualAccount(bob, "Bob", "Test", "🏦"), [
    { bookingDate: "2026-12-05", amountCents: -1399, rawLabel: "PRLV NETFLIX.COM" },
  ], "csv");

  assert.equal((await banking.listTransactions(alice, { search: "netflix" })).length, 2);
  assert.equal((await banking.listTransactions(alice, { search: "netflix", accountId: a1 })).length, 1);
  assert.equal((await banking.listTransactions(alice, { accountId: a2 })).length, 1);
  assert.equal((await banking.listTransactions(bob, { search: "netflix" })).length, 1, "Bob ne voit que la sienne");
  assert.equal((await banking.listTransactions(bob, { accountId: a1 })).length, 0, "le compte d'Alice reste fermé à Bob");
  assert.equal((await banking.listTransactions(alice, { search: "100%" })).length, 1, "% est cherché tel quel");
  assert.equal((await banking.listTransactions(alice, { search: "%" })).length, 1);
});

test("logos officiels : retrouvés par nom ou alias, https seulement, chez soi seulement", async () => {
  const banks = [
    { name: "Boursorama Banque", country: "FR", logo: "https://enablebanking.com/brands/FR/Boursorama/" },
    { name: "Crédit Mutuel", country: "FR", logo: "https://enablebanking.com/brands/FR/CreditMutuel/" },
    { name: "Banque Louche", country: "FR", logo: "http://exemple.test/logo.png" },
  ];
  assert.equal(banking.findBankLogo("Boursobank", banks), banks[0].logo);
  assert.equal(banking.findBankLogo("CREDIT MUTUEL", banks), banks[1].logo);
  assert.equal(banking.findBankLogo("Banque Louche", banks), null, "pas de http");
  assert.equal(banking.findBankLogo("Inconnue", banks), null);

  const a = await banking.createManualAccount(alice, "Bourso", "Boursorama Banque", "🏦");
  const b = await banking.createManualAccount(bob, "Bourso Bob", "Boursorama Banque", "🏦");
  assert.ok((await banking.fillBankLogos(alice, banks)) >= 1);
  assert.equal((await banking.listAccounts(alice)).find((x) => x.id === a)?.logo, banks[0].logo);
  assert.equal((await banking.listAccounts(bob)).find((x) => x.id === b)?.logo, null, "rien chez Bob");
});

test("date de départ : efface l'ancien historique et filtre les imports, pour tous les comptes", async () => {
  const history = await import("@/data/history");
  const a1 = await banking.createManualAccount(alice, "Départ 1", "Banque A", "🏦");
  const a2 = await banking.createManualAccount(alice, "Départ 2", "Banque B", "🏦");
  await banking.insertLines(alice, a1, [
    { bookingDate: "2026-09-15", amountCents: -1000, rawLabel: "CB VIEUX ACHAT" },
    { bookingDate: "2026-10-02", amountCents: -2000, rawLabel: "CB NOUVEL ACHAT" },
  ], "csv");
  await banking.insertLines(alice, a2, [{ bookingDate: "2026-08-01", amountCents: -500, rawLabel: "CB TRES VIEUX" }], "csv");
  // Bob n'est jamais touché.
  const b1 = await banking.createManualAccount(bob, "Bob", "Banque", "🏦");
  await banking.insertLines(bob, b1, [{ bookingDate: "2026-09-01", amountCents: -100, rawLabel: "CB BOB" }], "csv");

  assert.equal(await history.countLinesBefore(alice, "2026-10-01"), 2);
  assert.equal(await history.setHistoryStart(alice, "2026-10-01"), 2);
  assert.equal(await history.getHistoryStart(alice), "2026-10-01");
  const left = await db.select({ d: transaction.bookingDate }).from(transaction).where(inArray(transaction.accountId, [a1, a2]));
  assert.deepEqual(left.map((l) => l.d), ["2026-10-02"]);
  assert.equal(await history.countLinesBefore(bob, "2026-10-01"), 1);

  // Un import ultérieur (sur n'importe quel compte) ignore les lignes trop anciennes.
  const added = await banking.insertLines(alice, a2, [
    { bookingDate: "2026-09-30", amountCents: -700, rawLabel: "CB AVANT" },
    { bookingDate: "2026-10-01", amountCents: -800, rawLabel: "CB PILE" },
  ], "csv");
  assert.equal(added, 1);

  // Sans date de départ, tout repasse.
  await history.setHistoryStart(alice, null);
  assert.equal(await banking.insertLines(alice, a2, [{ bookingDate: "2026-09-30", amountCents: -700, rawLabel: "CB AVANT" }], "csv"), 1);
});

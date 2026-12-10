import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { category, transaction, user } from "@/db/schema";
import * as banking from "@/data/banking";
import * as brain from "@/data/brain";
import * as categories from "@/data/categories";
import { cleanLabel, searchableLabel } from "@/lib/brain/clean";
import { findMerchant } from "@/lib/brain/merchants";
import { findMatchingRule } from "@/lib/brain/rules";
import { DEFAULT_CATEGORIES } from "@/lib/default-categories";

const alice = `test-alice-${randomUUID()}`;
const bob = `test-bob-${randomUUID()}`;
after(async () => {
  await db.delete(user).where(inArray(user.id, [alice, bob]));
  process.exit(0);
});

test("nettoyage des libellés", () => {
  assert.equal(cleanLabel("CB CARREFOUR MARKET 08/12 PARIS 15"), "Carrefour Market Paris");
  assert.equal(cleanLabel("PRLV SEPA NETFLIX.COM 123456789"), "Netflix.com");
  assert.equal(cleanLabel("CARTE 02/12/26 BOULANGERIE DU COIN CB*1234"), "Boulangerie du Coin");
  assert.equal(cleanLabel("VIR INST RECU DE MME DUPONT"), "Mme Dupont");
});

test("détection des marchands", () => {
  assert.equal(findMerchant("CB UBER EATS 01/12")?.name, "Uber Eats");
  assert.equal(findMerchant("CB UBER TRIP 07/12")?.name, "Uber");
  assert.equal(findMerchant("PRLV FREE MOBILE")?.category, "Factures");
  assert.equal(findMerchant("CB BOULANGERIE PAUL"), null);
});

test("règles : toutes les conditions doivent coller, priorité respectée", () => {
  const rules = [
    { id: "a", priority: 0, categoryId: "c1", payeeId: null, conditions: [{ field: "label" as const, op: "contains" as const, value: "uber" }] },
    { id: "b", priority: 5, categoryId: "c2", payeeId: null, conditions: [{ field: "label" as const, op: "contains" as const, value: "uber" }, { field: "amount" as const, op: "gt" as const, value: "30" }] },
  ];
  assert.equal(findMatchingRule(rules, { rawLabel: "CB UBER", amountCents: -1200 })?.id, "a");
  assert.equal(findMatchingRule(rules, { rawLabel: "CB UBER", amountCents: -4500 })?.id, "b");
  assert.equal(findMatchingRule(rules, { rawLabel: "SNCF", amountCents: -4500 }), null);
});

test("tiers auto, suggestion, apprentissage et règles de bout en bout", async () => {
  await db.insert(user).values([
    { id: alice, name: "Alice", email: `${alice}@test.dev` },
    { id: bob, name: "Bob", email: `${bob}@test.dev` },
  ]);
  await db.insert(category).values(DEFAULT_CATEGORIES.map((c) => ({ ...c, userId: alice })));
  const cats = new Map((await db.select().from(category).where(eq(category.userId, alice))).map((c) => [c.name, c.id]));
  const acc = await banking.createManualAccount(alice, "Courant", "Test", "🏦");

  await banking.insertLines(alice, acc, [
    { bookingDate: "2026-12-01", amountCents: -4590, rawLabel: "CB CARREFOUR MARKET 01/12" },
    { bookingDate: "2026-12-03", amountCents: -2310, rawLabel: "CB CARREFOUR CITY 03/12" },
    { bookingDate: "2026-12-02", amountCents: -320, rawLabel: "CB BOULANGERIE PAUL 02/12" },
    { bookingDate: "2026-12-04", amountCents: -1500, rawLabel: "VIR INST A M. MARTIN COURS DE PIANO" },
  ], "csv");

  const queue = await brain.sortingQueue(alice);
  assert.equal(queue.length, 4);
  const carrefour = queue.filter((q) => q.payeeName === "Carrefour");
  assert.equal(carrefour.length, 2, "les deux Carrefour partagent le même tiers");
  assert.equal(carrefour[0].suggestion?.categoryId, cats.get("Courses"), "suggestion « Courses »");
  assert.equal(queue.find((q) => q.payeeName === "Boulangerie Paul")?.suggestion?.categoryId, cats.get("Courses"), "mot-clé boulangerie");

  // Bob ne peut pas classer les lignes d'Alice.
  assert.equal(await brain.classify(bob, carrefour[0].id, cats.get("Courses")!), null);

  // Alice classe un Carrefour : l'autre suit, et Moola retient.
  const res = await brain.classify(alice, carrefour[0].id, cats.get("Courses")!);
  assert.equal(res?.similar.length, 1);
  await banking.insertLines(alice, acc, [{ bookingDate: "2026-12-08", amountCents: -990, rawLabel: "CB CARREFOUR EXPRESS 08/12" }], "csv");
  const [newLine] = await db.select().from(transaction).where(and(eq(transaction.userId, alice), eq(transaction.bookingDate, "2026-12-08")));
  assert.equal(newLine.categoryId, cats.get("Courses"), "nouvelle ligne Carrefour rangée toute seule");
  assert.equal(newLine.categorySource, "payee");

  // Règle : « libellé contient PIANO » → Loisirs, appliquée à l'existant.
  const preview = await brain.previewRule(alice, [{ field: "label", op: "contains", value: "piano" }]);
  assert.equal(preview.count, 1);
  const saved = await brain.saveRule(alice, null, { conditions: [{ field: "label", op: "contains", value: "piano" }], categoryId: cats.get("Loisirs")!, priority: 0, applyToAll: false });
  assert.equal(saved?.applied, 1);
  assert.equal(await brain.countToSort(alice), 1, "il ne reste que la boulangerie");

  // Règle d'Alice sur une catégorie de Bob : refusée.
  assert.equal(await brain.saveRule(bob, null, { conditions: [{ field: "label", op: "contains", value: "x" }], categoryId: cats.get("Loisirs")!, priority: 0, applyToAll: false }), null);
  assert.equal((await brain.listPayees(bob)).length, 0);
});

test("une même catégorie reçoit débits et crédits : Santé = soins et remboursements CPAM", async () => {
  assert.equal(findMerchant("VIR CPAM DE PARIS REMB SOINS")?.category, "Santé");
  const mixed = `test-mixte-${randomUUID()}`;
  await db.insert(user).values({ id: mixed, name: "Mixte", email: `${mixed}@test.dev` });
  try {
    await db.insert(category).values({ userId: mixed, name: "Santé", icon: "💊", color: "#ef4444" });
    const acc = await banking.createManualAccount(mixed, "Courant", "Test", "🏦");
    await banking.insertLines(mixed, acc, [
      { bookingDate: "2026-12-01", amountCents: -2500, rawLabel: "CB PHARMACIE DU CENTRE" },
      { bookingDate: "2026-12-03", amountCents: 1750, rawLabel: "VIR CPAM DE PARIS" },
    ], "csv");
    const [sante] = await db.select().from(category).where(and(eq(category.userId, mixed), eq(category.name, "Santé")));
    const queue = await brain.sortingQueue(mixed);
    assert.equal(queue.length, 2);
    for (const q of queue) assert.equal(q.suggestion?.categoryId, sante.id, `${q.rawLabel} → Santé`);
    for (const q of queue) await brain.classify(mixed, q.id, sante.id, false);
    const [cat] = (await categories.listCategories(mixed)).filter((c) => c.id === sante.id);
    assert.deepEqual([cat.debits, cat.credits], [1, 1], "usage compté par sens de ligne");
  } finally {
    await db.delete(user).where(eq(user.id, mixed));
  }
});

test("renommer un tiers : toutes ses lignes suivent, les prochaines aussi, avec le signe « renommé »", async () => {
  const u = `test-renomme-${randomUUID()}`;
  const other = `test-autre-${randomUUID()}`;
  await db.insert(user).values([
    { id: u, name: "R", email: `${u}@test.dev` },
    { id: other, name: "O", email: `${other}@test.dev` },
  ]);
  try {
    const acc = await banking.createManualAccount(u, "Courant", "Test", "🏦");
    await banking.insertLines(u, acc, [
      { bookingDate: "2026-12-01", amountCents: -4210, rawLabel: "PAIEMENT PSC LILLE JMFE" },
      { bookingDate: "2026-12-02", amountCents: -1890, rawLabel: "PAIEMENT PSC LILLE JMFE" },
      { bookingDate: "2026-12-03", amountCents: -990, rawLabel: "CB BOULANGERIE DU COIN" },
    ], "csv");
    const oAcc = await banking.createManualAccount(other, "Courant", "Test", "🏦");
    await banking.insertLines(other, oAcc, [{ bookingDate: "2026-12-01", amountCents: -100, rawLabel: "PAIEMENT PSC LILLE JMFE" }], "csv");

    const before = await banking.listTransactions(u);
    const psc = before.find((l) => l.rawLabel.startsWith("PAIEMENT"))!;
    assert.equal(psc.payeeRenamed, false, "nom d'origine : pas de signe");
    const p = await brain.setTxPayee(u, psc.id, "Carrefour Moselle");
    assert.equal(p?.name, "Carrefour Moselle");

    const after = await banking.listTransactions(u);
    const renamed = after.filter((l) => l.rawLabel.startsWith("PAIEMENT"));
    assert.equal(renamed.length, 2);
    for (const l of renamed) {
      assert.equal(l.payeeName, "Carrefour Moselle");
      assert.equal(l.payeeRenamed, true);
    }
    assert.equal(after.find((l) => l.rawLabel.includes("BOULANGERIE"))?.payeeRenamed, false);

    // Prochain import : l'ancien nom arrive directement sous le nouveau.
    await banking.insertLines(u, acc, [{ bookingDate: "2026-12-09", amountCents: -2500, rawLabel: "PAIEMENT PSC LILLE JMFE" }], "csv");
    const next = (await banking.listTransactions(u)).find((l) => l.bookingDate === "2026-12-09")!;
    assert.equal(next.payeeName, "Carrefour Moselle");

    // Renommer vers un tiers existant fusionne, et l'alias suit.
    const boul = after.find((l) => l.rawLabel.includes("BOULANGERIE"))!;
    await brain.setTxPayee(u, next.id, "Boulangerie du Coin");
    const merged = await banking.listTransactions(u);
    assert.equal(merged.filter((l) => l.payeeName === "Boulangerie du Coin").length, 4);
    assert.equal(merged.find((l) => l.id === boul.id)?.payeeRenamed, false);

    // Chez l'autre utilisateur, rien ne bouge.
    const [o] = await banking.listTransactions(other);
    assert.notEqual(o.payeeName, "Carrefour Moselle");
    assert.notEqual(o.payeeName, "Boulangerie du Coin");
  } finally {
    await db.delete(user).where(inArray(user.id, [u, other]));
  }
});

test("« C'est quoi ? » : seul un libellé sans date ni numéro de carte part sur Internet", async () => {
  assert.equal(searchableLabel("CARTE 04/12/26 L ATELIER D AMAY2 CB*3464"), "L ATELIER D AMAY2");
  assert.equal(searchableLabel("PAIEMENT PAR CARTE X4521 SNCF INTERNET 07/12"), "SNCF INTERNET");
  const { searchUrl } = await import("@/lib/search-url");
  assert.ok(!searchUrl("CARTE 04/12/26 L ATELIER D AMAY2 CB*3464").includes("3464"));
  const saved = { ...process.env };
  for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE", "MOOLA_IDENTIFY"]) delete process.env[k];
  try {
    const { identifyMerchant } = await import("@/lib/identify");
    const r = await identifyMerchant("CB TRUC", -1000, ["Courses"]);
    assert.deepEqual(r, { ok: false, reason: "not_configured" }, "sans clé : pas d'appel, repli sur Google");
  } finally {
    Object.assign(process.env, saved);
  }
});

test("« Plus tard » est mémorisé : la ligne passe en fin de file au retour", async () => {
  const u = `test-skip-${randomUUID()}`;
  await db.insert(user).values({ id: u, name: "S", email: `${u}@test.dev` });
  try {
    const acc = await banking.createManualAccount(u, "Courant", "Test", "🏦");
    await banking.insertLines(u, acc, [
      { bookingDate: "2026-12-03", amountCents: -100, rawLabel: "LIGNE ZZZ UN" },
      { bookingDate: "2026-12-02", amountCents: -200, rawLabel: "LIGNE ZZZ DEUX" },
      { bookingDate: "2026-12-01", amountCents: -300, rawLabel: "LIGNE ZZZ TROIS" },
    ], "csv");
    const q1 = await brain.sortingQueue(u);
    assert.equal(q1[0].rawLabel, "LIGNE ZZZ UN");
    await brain.skipTx(u, q1[0].id);
    await brain.skipTx(u, q1[1].id);
    const q2 = await brain.sortingQueue(u);
    assert.deepEqual(q2.map((q) => q.rawLabel), ["LIGNE ZZZ TROIS", "LIGNE ZZZ UN", "LIGNE ZZZ DEUX"]);
  } finally {
    await db.delete(user).where(eq(user.id, u));
  }
});

test("précision libre sur une ligne : enregistrée, cherchable, cloisonnée", async () => {
  const u = `test-memo-${randomUUID()}`;
  const v = `test-memo-v-${randomUUID()}`;
  await db.insert(user).values([{ id: u, name: "M", email: `${u}@test.dev` }, { id: v, name: "V", email: `${v}@test.dev` }]);
  try {
    const acc = await banking.createManualAccount(u, "Courant", "Test", "🏦");
    await banking.insertLines(u, acc, [{ bookingDate: "2026-12-05", amountCents: -2999, rawLabel: "AMAZON PAYMENTS" }], "csv");
    const [l] = await banking.listTransactions(u);
    assert.equal(await brain.setMemo(v, l.id, "pirate"), false);
    assert.equal(await brain.setMemo(u, l.id, "Chargeur iPhone"), true);
    const [found] = await banking.listTransactions(u, { search: "chargeur" });
    assert.equal(found?.memo, "Chargeur iPhone");
    await brain.setMemo(u, l.id, null);
    assert.equal((await banking.listTransactions(u, { search: "chargeur" })).length, 0);
  } finally {
    await db.delete(user).where(inArray(user.id, [u, v]));
  }
});

test("règle « l'intitulé est … » : renomme les lignes qui collent, seule ou avec une catégorie, et les prochaines", async () => {
  const u = `test-regle-nom-${randomUUID()}`;
  await db.insert(user).values({ id: u, name: "R", email: `${u}@test.dev` });
  try {
    await db.insert(category).values({ userId: u, name: "Pro", icon: "💼", color: "#000000" });
    const [pro] = await db.select().from(category).where(eq(category.userId, u));
    const acc = await banking.createManualAccount(u, "Courant", "Test", "🏦");
    await banking.insertLines(u, acc, [
      { bookingDate: "2026-11-30", amountCents: 250000, rawLabel: "VIR REMUNERATION GERANT PILGRIM CK3V26332" },
      { bookingDate: "2026-10-31", amountCents: 250000, rawLabel: "PILGRIM VK62361ZJ0LK8Q01" },
      { bookingDate: "2026-10-15", amountCents: -1200, rawLabel: "CB BOULANGERIE" },
    ], "csv");
    const cond = [{ field: "label" as const, op: "contains" as const, value: "PILGRIM" }];
    const onlyName = await brain.saveRule(u, null, { conditions: cond, categoryId: null, payeeName: "Pilgrim (rémunération)", priority: 0, applyToAll: false });
    assert.equal(onlyName?.renamed, 2);
    let lines = await banking.listTransactions(u);
    for (const l of lines.filter((x) => x.rawLabel.includes("PILGRIM"))) {
      assert.equal(l.payeeName, "Pilgrim (rémunération)");
      assert.equal(l.payeeRenamed, true);
      assert.equal(l.categoryId, null, "sans catégorie dans la règle, rien n'est rangé");
    }
    // Même règle, avec la catégorie en plus.
    const both = await brain.saveRule(u, onlyName!.id, { conditions: cond, categoryId: pro.id, payeeName: "Pilgrim (rémunération)", priority: 0, applyToAll: false });
    assert.equal(both?.applied, 2);
    // Prochain import.
    await banking.insertLines(u, acc, [{ bookingDate: "2026-12-31", amountCents: 250000, rawLabel: "VIR PILGRIM XX99" }], "csv");
    lines = await banking.listTransactions(u);
    const next = lines.find((l) => l.bookingDate === "2026-12-31")!;
    assert.equal(next.payeeName, "Pilgrim (rémunération)");
    assert.equal(next.categoryId, pro.id);
    assert.notEqual(lines.find((l) => l.rawLabel.includes("BOULANGERIE"))?.payeeName, "Pilgrim (rémunération)");
    assert.equal(await brain.saveRule(u, null, { conditions: cond, categoryId: null, payeeName: null, priority: 0, applyToAll: false }), null, "il faut au moins une action");
  } finally {
    await db.delete(user).where(eq(user.id, u));
  }
});

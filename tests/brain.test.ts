import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { category, transaction, user } from "@/db/schema";
import * as banking from "@/data/banking";
import * as brain from "@/data/brain";
import * as categories from "@/data/categories";
import { cleanLabel } from "@/lib/brain/clean";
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

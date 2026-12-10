import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { transaction, user } from "@/db/schema";
import * as alerts from "@/data/alerts";
import * as banking from "@/data/banking";
import * as brain from "@/data/brain";

const alice = `test-alice-${randomUUID()}`;
const bob = `test-bob-${randomUUID()}`;
after(async () => {
  await db.delete(user).where(inArray(user.id, [alice, bob]));
  process.exit(0);
});

test("alertes automatiques et manuelles", async () => {
  await db.insert(user).values([
    { id: alice, name: "Alice", email: `${alice}@test.dev` },
    { id: bob, name: "Bob", email: `${bob}@test.dev` },
  ]);
  const acc = await banking.createManualAccount(alice, "Courant", "Test", "🏦");
  await banking.insertLines(alice, acc, [
    { bookingDate: "2026-11-01", amountCents: -3000, rawLabel: "CB CARREFOUR 01/11" },
    { bookingDate: "2026-11-08", amountCents: -2500, rawLabel: "CB CARREFOUR 08/11" },
    { bookingDate: "2026-11-15", amountCents: -3500, rawLabel: "CB CARREFOUR 15/11" },
  ], "csv");
  await banking.insertLines(alice, acc, [
    { bookingDate: "2026-12-01", amountCents: -4999, rawLabel: "PRLV ABONNEMENT SALLE" },
    { bookingDate: "2026-12-02", amountCents: -4999, rawLabel: "PRLV ABONNEMENT SALLE" },
    { bookingDate: "2026-12-03", amountCents: -32000, rawLabel: "CB CARREFOUR 03/12" },
    { bookingDate: "2026-12-04", amountCents: -25000, rawLabel: "VIR INCONNU XYZ" },
    { bookingDate: "2026-12-05", amountCents: -350, rawLabel: "CB CAFE" },
  ], "csv");

  const list = await alerts.listAlerts(alice);
  const reasons = list.map((a) => `${a.alertReason}:${a.amountCents}`).sort();
  assert.deepEqual(reasons, ["duplicate:-4999", "new_large:-25000", "unusual:-32000"]);
  assert.equal((await alerts.listAlerts(bob)).length, 0);

  // Marquage manuel : la ligne sort de « À trier ».
  const [cafe] = await db.select().from(transaction).where(and(eq(transaction.userId, alice), eq(transaction.amountCents, -350)));
  const before = await brain.countToSort(alice);
  assert.equal(await alerts.flagTx(bob, cafe.id, "pirate"), false, "Bob ne peut pas marquer");
  assert.equal(await alerts.flagTx(alice, cafe.id, "je ne reconnais pas"), true);
  assert.equal(await brain.countToSort(alice), before - 1);
  assert.equal(await alerts.countAlerts(alice), 4);

  // « C'est réglé » : l'alerte disparaît et ne revient pas.
  assert.equal(await alerts.resolveAlert(alice, cafe.id), true);
  assert.equal(await alerts.countAlerts(alice), 3);
  assert.equal(await alerts.detectAlerts(alice, [cafe.id]), 0);
});

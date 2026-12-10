// Vérifie qu'un utilisateur ne peut ni voir, ni modifier, ni supprimer
// les catégories d'un autre. Lancer avec : pnpm test
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import * as categories from "@/data/categories";

const alice = `test-alice-${randomUUID()}`;
const bob = `test-bob-${randomUUID()}`;

after(async () => {
  await db.delete(user).where(inArray(user.id, [alice, bob]));
  process.exit(0);
});

test("les catégories sont hermétiques entre utilisateurs", async () => {
  await db.insert(user).values([
    { id: alice, name: "Alice", email: `${alice}@test.dev` },
    { id: bob, name: "Bob", email: `${bob}@test.dev` },
  ]);
  await categories.createCategory(alice, { name: "Secret", icon: "🤫", color: "#000000", kind: "expense" });
  const [secret] = await categories.listCategories(alice);

  assert.equal((await categories.listCategories(bob)).length, 0, "Bob ne voit rien");
  assert.equal(
    await categories.updateCategory(bob, secret.id, { name: "Piraté", icon: "🏴‍☠️", color: "#ff0000", kind: "expense" }),
    false,
    "Bob ne peut pas modifier",
  );
  assert.equal(await categories.deleteCategory(bob, secret.id), false, "Bob ne peut pas supprimer");

  const [still] = await categories.listCategories(alice);
  assert.equal(still.name, "Secret");
  assert.equal(await categories.deleteCategory(alice, secret.id), true, "Alice peut supprimer");
});

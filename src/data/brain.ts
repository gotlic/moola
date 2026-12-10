import "server-only";
import { and, count, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { bankAccount, category, payee, payeeAlias, rule, transaction } from "@/db/schema";
import { cleanLabel, normalize } from "@/lib/brain/clean";
import { findMerchant } from "@/lib/brain/merchants";
import { findMatchingRule, type RuleCondition } from "@/lib/brain/rules";

// Le « cerveau » de Moola. Toutes les fonctions sont cloisonnées par userId.

/** Nom de tiers déduit d'une ligne : marchand connu > contrepartie fournie par la banque > libellé nettoyé. */
export function guessPayee(rawLabel: string, counterparty?: string | null) {
  const m = findMerchant(normalize(`${counterparty ?? ""} ${rawLabel}`));
  if (m) return { name: m.name, icon: m.icon ?? null, merchantCategory: m.category };
  const name = counterparty?.trim() ? cleanLabel(counterparty) : cleanLabel(rawLabel);
  return { name, icon: null, merchantCategory: null };
}

/** Le nom affiché n'est pas celui qu'on lirait sur la ligne : tiers renommé par l'utilisateur (ou par une règle). */
export function isRenamedPayee(payeeName: string | null, rawLabel: string, counterparty?: string | null) {
  return payeeName !== null && normalize(guessPayee(rawLabel, counterparty).name) !== normalize(payeeName);
}

export async function getOrCreatePayee(userId: string, name: string, icon: string | null = null) {
  const normName = normalize(name);
  // Nom déjà renommé par l'utilisateur : on suit son choix.
  const [alias] = await db
    .select({ p: payee })
    .from(payeeAlias)
    .innerJoin(payee, eq(payee.id, payeeAlias.payeeId))
    .where(and(eq(payeeAlias.userId, userId), eq(payeeAlias.normName, normName)));
  if (alias) return alias.p;
  const [p] = await db
    .insert(payee)
    .values({ userId, name, normName, icon })
    .onConflictDoUpdate({ target: [payee.userId, payee.normName], set: { normName } })
    .returning();
  return p;
}

/**
 * Range automatiquement les lignes pas encore classées :
 * 1) attribue un tiers, 2) applique la première règle qui colle, 3) sinon la catégorie apprise du tiers.
 */
export async function enrichUser(userId: string, onlyMissingPayee = false) {
  const pending = await db
    .select({
      id: transaction.id,
      rawLabel: transaction.rawLabel,
      counterparty: transaction.counterparty,
      amountCents: transaction.amountCents,
      payeeId: transaction.payeeId,
      categoryId: transaction.categoryId,
    })
    .from(transaction)
    .where(
      and(
        eq(transaction.userId, userId),
        onlyMissingPayee
          ? isNull(transaction.payeeId)
          : sql`(${transaction.payeeId} is null or ${transaction.categoryId} is null)`,
      ),
    );
  if (pending.length === 0) return 0;

  const rules = await db.select().from(rule).where(eq(rule.userId, userId));
  const payees = new Map((await db.select().from(payee).where(eq(payee.userId, userId))).map((p) => [p.id, p]));
  const ruleHits = new Map<string, number>();
  let classified = 0;

  for (const tx of pending) {
    let p = tx.payeeId ? payees.get(tx.payeeId) : undefined;
    if (!p) {
      const g = guessPayee(tx.rawLabel, tx.counterparty);
      p = await getOrCreatePayee(userId, g.name, g.icon);
      payees.set(p.id, p);
    }
    const update: Partial<typeof transaction.$inferInsert> = { payeeId: p.id };
    const r = findMatchingRule(rules, { rawLabel: tx.rawLabel, payeeName: p.name, amountCents: tx.amountCents });
    let ruleUsed = false;
    // Règle « l'intitulé est … » : la ligne passe sous le tiers choisi.
    if (r?.payeeId && r.payeeId !== p.id) {
      let target = payees.get(r.payeeId);
      if (!target) {
        [target] = await db.select().from(payee).where(and(eq(payee.id, r.payeeId), eq(payee.userId, userId)));
        if (target) payees.set(target.id, target);
      }
      if (target) {
        p = target;
        update.payeeId = target.id;
        ruleUsed = true;
      }
    }
    if (!tx.categoryId) {
      if (r?.categoryId) {
        Object.assign(update, { categoryId: r.categoryId, categorySource: "rule" as const });
        ruleUsed = true;
      } else if (p.defaultCategoryId) {
        Object.assign(update, { categoryId: p.defaultCategoryId, categorySource: "payee" as const });
      }
      if (update.categoryId) classified++;
    }
    if (r && ruleUsed) ruleHits.set(r.id, (ruleHits.get(r.id) ?? 0) + 1);
    await db.update(transaction).set(update).where(and(eq(transaction.id, tx.id), eq(transaction.userId, userId)));
  }
  for (const [id, n] of ruleHits) {
    await db.update(rule).set({ hits: sql`${rule.hits} + ${n}` }).where(eq(rule.id, id));
  }
  return classified;
}

// Les lignes marquées « inexpliquées » sortent de la file « À trier » : elles vivent dans « À vérifier ».
const notManualAlert = sql`(${transaction.alertReason} is null or ${transaction.alertReason} <> 'manual')`;

export async function countToSort(userId: string, accountId?: string | null) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(transaction)
    .where(
      and(
        eq(transaction.userId, userId),
        isNull(transaction.categoryId),
        notManualAlert,
        accountId ? eq(transaction.accountId, accountId) : undefined,
      ),
    );
  return n;
}

const KEYWORDS: [RegExp, string][] = [
  [/\b(SALAIRE|PAIE|REMUNERATION)\b/, "Salaire"],
  [/\b(LOYER|SYNDIC|COPRO)\b/, "Logement"],
  [/\b(PHARMACIE|MEDECIN|DR |DENTISTE|MUTUELLE|OPTIC)/, "Santé"],
  [/\b(RESTAU|BRASSERIE|PIZZ|SUSHI|BURGER|KEBAB|TRAITEUR)/, "Restaurants"],
  [/\b(BOULANGERIE|BOUCHERIE|PRIMEUR|EPICERIE|MARCHE)\b/, "Courses"],
  [/\b(PARKING|PEAGE|STATION|CARBURANT|GARAGE)\b/, "Transport"],
  [/\b(HOTEL|CAMPING|GITE)\b/, "Voyages"],
  [/\b(REMBOURSEMENT|REMB|AVOIR)\b/, "Remboursements"],
];

export type Suggestion = { categoryId: string; reason: "merchant" | "similar" | "keyword" };

/** File des lignes à trier, avec une suggestion pour chacune quand Moola a une idée. */
export async function sortingQueue(userId: string, limit = 60, accountId?: string | null) {
  const rows = await db
    .select({
      id: transaction.id,
      bookingDate: transaction.bookingDate,
      amountCents: transaction.amountCents,
      rawLabel: transaction.rawLabel,
      counterparty: transaction.counterparty,
      payeeId: payee.id,
      payeeName: payee.name,
      payeeIcon: payee.icon,
      accountName: bankAccount.name,
      accountLogo: bankAccount.logo,
      alertReason: transaction.alertReason,
      memo: transaction.memo,
      reminderNote: transaction.reminderNote,
      reminderDue: transaction.reminderDue,
      reminderDoneAt: transaction.reminderDoneAt,
    })
    .from(transaction)
    .innerJoin(bankAccount, eq(bankAccount.id, transaction.accountId))
    .leftJoin(payee, eq(payee.id, transaction.payeeId))
    .where(
      and(
        eq(transaction.userId, userId),
        isNull(transaction.categoryId),
        notManualAlert,
        accountId ? eq(transaction.accountId, accountId) : undefined,
      ),
    )
    // Les lignes jamais passées d'abord, puis celles mises « Plus tard », la plus ancienne remise en premier.
    .orderBy(sql`${transaction.sortSkippedAt} asc nulls first`, desc(transaction.bookingDate))
    .limit(limit);

  const cats = await db.select({ id: category.id, name: category.name }).from(category).where(eq(category.userId, userId));
  const byName = new Map(cats.map((c) => [normalize(c.name), c.id]));

  // Historique : catégorie la plus fréquente pour le premier mot de chaque tiers déjà classé.
  const history = await db
    .select({ name: payee.normName, categoryId: transaction.categoryId, n: count() })
    .from(transaction)
    .innerJoin(payee, eq(payee.id, transaction.payeeId))
    .where(and(eq(transaction.userId, userId), isNotNull(transaction.categoryId)))
    .groupBy(payee.normName, transaction.categoryId);
  const byFirstWord = new Map<string, { categoryId: string; n: number }>();
  for (const h of history) {
    const w = h.name.split(" ")[0];
    if (w.length < 3 || !h.categoryId) continue;
    const cur = byFirstWord.get(w);
    if (!cur || h.n > cur.n) byFirstWord.set(w, { categoryId: h.categoryId, n: h.n });
  }

  return rows.map((r) => {
    const label = normalize(`${r.counterparty ?? ""} ${r.rawLabel}`);
    let suggestion: Suggestion | null = null;
    const m = findMerchant(label);
    const mc = m && byName.get(normalize(m.category));
    if (mc) suggestion = { categoryId: mc, reason: "merchant" };
    if (!suggestion && r.payeeName) {
      const h = byFirstWord.get(normalize(r.payeeName).split(" ")[0]);
      if (h) suggestion = { categoryId: h.categoryId, reason: "similar" };
    }
    if (!suggestion) {
      for (const [re, cat] of KEYWORDS) {
        const id = re.test(label) ? byName.get(normalize(cat)) : undefined;
        if (id) { suggestion = { categoryId: id, reason: "keyword" }; break; }
      }
    }
    return { ...r, suggestion, payeeRenamed: isRenamedPayee(r.payeeName, r.rawLabel, r.counterparty) };
  });
}

/**
 * Classe une ligne. Moola retient le choix pour le tiers et range dans la foulée
 * toutes les autres lignes du même tiers encore en attente.
 */
export async function classify(userId: string, txId: string, categoryId: string, remember = true) {
  const [cat] = await db.select({ id: category.id }).from(category).where(and(eq(category.id, categoryId), eq(category.userId, userId)));
  if (!cat) return null;
  const [tx] = await db
    .update(transaction)
    .set({ categoryId, categorySource: "manual" })
    .where(and(eq(transaction.id, txId), eq(transaction.userId, userId)))
    .returning({ payeeId: transaction.payeeId });
  if (!tx) return null;
  let similar: string[] = [];
  if (remember && tx.payeeId) {
    await db.update(payee).set({ defaultCategoryId: categoryId }).where(and(eq(payee.id, tx.payeeId), eq(payee.userId, userId)));
    const res = await db
      .update(transaction)
      .set({ categoryId, categorySource: "payee" })
      .where(and(eq(transaction.userId, userId), eq(transaction.payeeId, tx.payeeId), isNull(transaction.categoryId)))
      .returning({ id: transaction.id });
    similar = res.map((r) => r.id);
  }
  return { similar };
}

/**
 * Remplace le tiers de toutes les lignes de `fromId` par `target`, garde l'ancien nom en alias
 * (les prochains imports suivent), reporte catégorie apprise, règles et alias, puis supprime l'ancien tiers.
 */
async function mergePayeeInto(userId: string, fromId: string, target: typeof payee.$inferSelect) {
  if (fromId === target.id) return;
  const [from] = await db.select().from(payee).where(and(eq(payee.id, fromId), eq(payee.userId, userId)));
  if (!from) return;
  await db.transaction(async (tx) => {
    await tx.update(transaction).set({ payeeId: target.id }).where(and(eq(transaction.userId, userId), eq(transaction.payeeId, from.id)));
    await tx.update(rule).set({ payeeId: target.id }).where(and(eq(rule.userId, userId), eq(rule.payeeId, from.id)));
    await tx.update(payeeAlias).set({ payeeId: target.id }).where(and(eq(payeeAlias.userId, userId), eq(payeeAlias.payeeId, from.id)));
    if (!target.defaultCategoryId && from.defaultCategoryId) {
      await tx.update(payee).set({ defaultCategoryId: from.defaultCategoryId }).where(eq(payee.id, target.id));
    }
    if (from.normName !== target.normName) {
      await tx
        .insert(payeeAlias)
        .values({ userId, payeeId: target.id, normName: from.normName })
        .onConflictDoUpdate({ target: [payeeAlias.userId, payeeAlias.normName], set: { payeeId: target.id } });
    }
    await tx.delete(payee).where(and(eq(payee.id, from.id), eq(payee.userId, userId)));
  });
}

/**
 * « Ce n'est pas le bon tiers » : renomme le tiers de la ligne. Toutes les lignes de ce tiers
 * passent sous le nouveau nom, et les prochaines lignes avec l'ancien nom aussi.
 */
export async function setTxPayee(userId: string, txId: string, name: string) {
  const [tx] = await db
    .select({ payeeId: transaction.payeeId })
    .from(transaction)
    .where(and(eq(transaction.id, txId), eq(transaction.userId, userId)));
  if (!tx) return null;
  const normName = normalize(name);
  const [existing] = await db.select().from(payee).where(and(eq(payee.userId, userId), eq(payee.normName, normName)));
  if (tx.payeeId && !existing) {
    // Nouveau nom libre : on renomme simplement le tiers, en gardant l'ancien nom en alias.
    const [from] = await db.select().from(payee).where(eq(payee.id, tx.payeeId));
    await db.transaction(async (t) => {
      await t
        .insert(payeeAlias)
        .values({ userId, payeeId: from.id, normName: from.normName })
        .onConflictDoUpdate({ target: [payeeAlias.userId, payeeAlias.normName], set: { payeeId: from.id } });
      await t.delete(payeeAlias).where(and(eq(payeeAlias.userId, userId), eq(payeeAlias.normName, normName)));
      await t.update(payee).set({ name, normName, icon: null }).where(and(eq(payee.id, from.id), eq(payee.userId, userId)));
    });
    const [p] = await db.select().from(payee).where(eq(payee.id, from.id));
    return p;
  }
  const target = existing ?? (await getOrCreatePayee(userId, name));
  if (tx.payeeId) await mergePayeeInto(userId, tx.payeeId, target);
  else await db.update(transaction).set({ payeeId: target.id }).where(and(eq(transaction.id, txId), eq(transaction.userId, userId)));
  return target;
}

export async function setMemo(userId: string, txId: string, memo: string | null) {
  const res = await db
    .update(transaction)
    .set({ memo })
    .where(and(eq(transaction.id, txId), eq(transaction.userId, userId)))
    .returning({ id: transaction.id });
  return res.length > 0;
}

export async function skipTx(userId: string, txId: string) {
  await db
    .update(transaction)
    .set({ sortSkippedAt: new Date() })
    .where(and(eq(transaction.id, txId), eq(transaction.userId, userId)));
}

// ---------- Tiers ----------

export async function getOwnedTx(userId: string, txId: string) {
  const [tx] = await db
    .select({ id: transaction.id, rawLabel: transaction.rawLabel, amountCents: transaction.amountCents })
    .from(transaction)
    .where(and(eq(transaction.id, txId), eq(transaction.userId, userId)));
  return tx ?? null;
}

export async function countPayeeLines(userId: string, payeeId: string) {
  const [{ n }] = await db.select({ n: count() }).from(transaction).where(and(eq(transaction.userId, userId), eq(transaction.payeeId, payeeId)));
  return n;
}

export async function listPayees(userId: string) {
  return db
    .select({
      id: payee.id,
      name: payee.name,
      icon: payee.icon,
      defaultCategoryId: payee.defaultCategoryId,
      lines: sql<number>`count(${transaction.id})::int`,
      totalCents: sql<number>`coalesce(sum(${transaction.amountCents}), 0)::bigint`,
    })
    .from(payee)
    .leftJoin(transaction, eq(transaction.payeeId, payee.id))
    .where(eq(payee.userId, userId))
    .groupBy(payee.id)
    .orderBy(desc(sql`count(${transaction.id})`), payee.name);
}

export async function updatePayee(userId: string, id: string, input: { name: string; icon: string | null; defaultCategoryId: string | null }) {
  const normName = normalize(input.name);
  const [clash] = await db.select({ id: payee.id }).from(payee).where(and(eq(payee.userId, userId), eq(payee.normName, normName), ne(payee.id, id)));
  if (clash) {
    // Même nom qu'un tiers existant : on fusionne (l'ancien nom reste reconnu).
    const [target] = await db.select().from(payee).where(eq(payee.id, clash.id));
    await mergePayeeInto(userId, id, target);
    id = clash.id;
  } else {
    const [old] = await db.select({ normName: payee.normName }).from(payee).where(and(eq(payee.id, id), eq(payee.userId, userId)));
    if (old && old.normName !== normName) {
      await db
        .insert(payeeAlias)
        .values({ userId, payeeId: id, normName: old.normName })
        .onConflictDoUpdate({ target: [payeeAlias.userId, payeeAlias.normName], set: { payeeId: id } });
    }
  }
  await db.delete(payeeAlias).where(and(eq(payeeAlias.userId, userId), eq(payeeAlias.normName, normName)));
  await db.update(payee).set({ name: input.name, normName, icon: input.icon, defaultCategoryId: input.defaultCategoryId }).where(and(eq(payee.id, id), eq(payee.userId, userId)));
  if (input.defaultCategoryId) {
    await db
      .update(transaction)
      .set({ categoryId: input.defaultCategoryId, categorySource: "payee" })
      .where(and(eq(transaction.userId, userId), eq(transaction.payeeId, id), isNull(transaction.categoryId)));
  }
  return { merged: Boolean(clash) };
}

export async function deletePayee(userId: string, id: string) {
  await db.delete(payee).where(and(eq(payee.id, id), eq(payee.userId, userId)));
}

// ---------- Règles ----------

export async function listRules(userId: string) {
  return db
    .select({
      id: rule.id,
      conditions: rule.conditions,
      categoryId: rule.categoryId,
      priority: rule.priority,
      hits: rule.hits,
      categoryName: category.name,
      categoryIcon: category.icon,
      categoryColor: category.color,
      payeeName: payee.name,
    })
    .from(rule)
    .leftJoin(category, eq(category.id, rule.categoryId))
    .leftJoin(payee, eq(payee.id, rule.payeeId))
    .where(eq(rule.userId, userId))
    .orderBy(desc(rule.priority), desc(rule.createdAt));
}

async function ownsCategory(userId: string, categoryId: string) {
  const [c] = await db.select({ id: category.id }).from(category).where(and(eq(category.id, categoryId), eq(category.userId, userId)));
  return Boolean(c);
}

export async function saveRule(
  userId: string,
  id: string | null,
  input: { conditions: RuleCondition[]; categoryId: string | null; payeeName?: string | null; priority: number; applyToAll: boolean },
) {
  if (!input.categoryId && !input.payeeName) return null;
  if (input.categoryId && !(await ownsCategory(userId, input.categoryId))) return null;
  // « L'intitulé est … » : le tiers cible (créé au besoin).
  const target = input.payeeName ? await getOrCreatePayee(userId, input.payeeName) : null;
  const values = { conditions: input.conditions, categoryId: input.categoryId, payeeId: target?.id ?? null, priority: input.priority };
  let ruleId = id;
  if (id) {
    const res = await db.update(rule).set(values).where(and(eq(rule.id, id), eq(rule.userId, userId))).returning({ id: rule.id });
    if (!res.length) return null;
  } else {
    const [r] = await db.insert(rule).values({ userId, ...values }).returning({ id: rule.id });
    ruleId = r.id;
  }
  // Renommage : toutes les lignes qui collent passent sous le nouvel intitulé (même celles déjà rangées).
  let renamed = 0;
  if (target) {
    const all = await db
      .select({ id: transaction.id, rawLabel: transaction.rawLabel, amountCents: transaction.amountCents, payeeName: payee.name, payeeId: transaction.payeeId })
      .from(transaction)
      .leftJoin(payee, eq(payee.id, transaction.payeeId))
      .where(eq(transaction.userId, userId));
    const probe = [{ id: ruleId!, conditions: input.conditions, categoryId: null, payeeId: null, priority: 0 }];
    const toRename = all.filter((r) => r.payeeId !== target.id && findMatchingRule(probe, r)).map((r) => r.id);
    if (toRename.length) {
      await db.update(transaction).set({ payeeId: target.id }).where(and(eq(transaction.userId, userId), inArray(transaction.id, toRename)));
      renamed = toRename.length;
    }
  }
  if (!input.categoryId) {
    if (renamed) await db.update(rule).set({ hits: sql`${rule.hits} + ${renamed}` }).where(eq(rule.id, ruleId!));
    return { id: ruleId!, applied: 0, renamed };
  }
  // Rejoue la règle sur l'existant : lignes non classées, et si demandé, celles rangées automatiquement.
  const rows = await db
    .select({ id: transaction.id, rawLabel: transaction.rawLabel, amountCents: transaction.amountCents, payeeName: payee.name })
    .from(transaction)
    .leftJoin(payee, eq(payee.id, transaction.payeeId))
    .where(
      and(
        eq(transaction.userId, userId),
        input.applyToAll
          ? sql`(${transaction.categorySource} is null or ${transaction.categorySource} <> 'manual')`
          : isNull(transaction.categoryId),
      ),
    );
  const fake = [{ id: ruleId!, conditions: input.conditions, categoryId: input.categoryId, payeeId: null, priority: 0 }];
  const ids = rows.filter((r) => findMatchingRule(fake, r)).map((r) => r.id);
  if (ids.length) {
    await db.update(transaction).set({ categoryId: input.categoryId!, categorySource: "rule" }).where(and(eq(transaction.userId, userId), inArray(transaction.id, ids)));
    await db.update(rule).set({ hits: sql`${rule.hits} + ${ids.length}` }).where(eq(rule.id, ruleId!));
  }
  return { id: ruleId!, applied: ids.length, renamed };
}

export async function deleteRule(userId: string, id: string) {
  await db.delete(rule).where(and(eq(rule.id, id), eq(rule.userId, userId)));
}

/** Aperçu : combien de lignes existantes une règle toucherait. */
export async function previewRule(userId: string, conditions: RuleCondition[]) {
  const rows = await db
    .select({ id: transaction.id, rawLabel: transaction.rawLabel, amountCents: transaction.amountCents, payeeName: payee.name })
    .from(transaction)
    .leftJoin(payee, eq(payee.id, transaction.payeeId))
    .where(eq(transaction.userId, userId));
  const fake = [{ id: "x", conditions, categoryId: "x", payeeId: null, priority: 0 }];
  const matched = rows.filter((r) => findMatchingRule(fake, r));
  return { count: matched.length, examples: matched.slice(0, 3).map((r) => r.payeeName ?? r.rawLabel) };
}

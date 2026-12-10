"use client";

import { Check, Pencil, SkipForward, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { CategoryGrid, type Cat } from "@/components/category-grid";
import { BankLogo } from "@/components/bank-logo";
import { RenamedBadge } from "@/components/renamed-badge";
import { IdentifyPanel } from "@/components/identify-panel";
import { ReminderPanel } from "@/components/reminder";
import { MemoField } from "@/components/memo-field";
import { looksLikeBankFee } from "@/lib/reminder-presets";
import { formatCents, formatDay } from "@/lib/format";
import { AlertBadge, type AlertReason } from "@/components/alert-badge";
import { classifyAction, flagAction, renameTxPayeeAction, skipAction } from "../brain-actions";

type Item = {
  id: string;
  bookingDate: string;
  amountCents: number;
  rawLabel: string;
  payeeId: string | null;
  payeeName: string | null;
  payeeRenamed: boolean;
  payeeIcon: string | null;
  accountName: string;
  accountLogo: string | null;
  alertReason: AlertReason | null;
  memo: string | null;
  reminderNote: string | null;
  reminderDue: string | null;
  reminderDoneAt: Date | null;
  suggestion: { categoryId: string; reason: "merchant" | "similar" | "keyword" } | null;
};

const CHEERS = ["Bien vu ! 👌", "Rangé ✨", "Et hop ! 🪄", "Nickel 😎", "Top ! 🙌", "Parfait 💯"];

export function SortingDeck({ queue, total, categories }: { queue: Item[]; total: number; categories: Cat[] }) {
  const router = useRouter();
  const [items, setItems] = useState(queue);
  const [prevQueue, setPrevQueue] = useState(queue);
  // Nouvelle file venue du serveur : on ne l'adopte que quand la file locale est vide,
  // pour ne pas perdre la carte en cours ni la progression.
  if (queue !== prevQueue) {
    setPrevQueue(queue);
    if (items.length === 0) setItems(queue);
  }
  const [done, setDone] = useState(0);
  const [streak, setStreak] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [editingPayee, setEditingPayee] = useState(false);
  const [payeeDraft, setPayeeDraft] = useState("");
  const [anim, setAnim] = useState<"in" | "out">("in");
  const [flagging, setFlagging] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [flagNote, setFlagNote] = useState("");
  const [pending, startTransition] = useTransition();

  const current = items[0];
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const suggested = current?.suggestion ? catById.get(current.suggestion.categoryId) : undefined;
  // Pas de type dépense/revenu : on met d'abord les catégories que tu utilises le plus
  // pour ce sens de ligne (débit ou crédit), puis les autres par ordre alphabétique.
  const isCredit = (current?.amountCents ?? 0) > 0;
  const ordered = useMemo(() => {
    const use = (c: Cat) => (isCredit ? c.credits : c.debits) ?? 0;
    return [...categories].sort((a, b) => use(b) - use(a) || a.name.localeCompare(b.name, "fr"));
  }, [categories, isCredit]);
  const remaining = Math.max(total, items.length);
  const progress = total ? Math.round((done / (done + remaining)) * 100) : 100;

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 2600);
  };

  const pick = useCallback(
    (cat: Cat) => {
      if (!current || pending) return;
      const item = current;
      setAnim("out");
      startTransition(async () => {
        const res = await classifyAction(item.id, cat.id);
        const gone = new Set([item.id, ...res.similar]);
        setItems((list) => list.filter((i) => !gone.has(i.id)));
        setDone((d) => d + gone.size);
        setStreak((s) => s + 1);
        setAnim("in");
        setEditingPayee(false);
        setReminding(false);
        const name = item.payeeName ?? "ce tiers";
        flash(
          res.similar.length
            ? `${cat.icon} +${res.similar.length} autre${res.similar.length > 1 ? "s" : ""} ligne${res.similar.length > 1 ? "s" : ""} ${name} rangée${res.similar.length > 1 ? "s" : ""} aussi ✨`
            : `${CHEERS[Math.floor(Math.random() * CHEERS.length)]} Je retiens : ${name} → ${cat.icon} ${cat.name}`,
        );
      });
    },
    [current, pending],
  );

  // Réponse de « C'est quoi ? » acceptée : on renomme le tiers (toutes ses lignes) puis on range.
  function applyIdentified(name: string | null, cat: Cat | null) {
    if (!current) return;
    const item = current;
    startTransition(async () => {
      let payeeName = item.payeeName;
      if (name && name !== item.payeeName) {
        const p = await renameTxPayeeAction(item.id, name);
        payeeName = p.name;
        const renamed = { payeeId: p.id, payeeName: p.name, payeeIcon: null, payeeRenamed: true };
        setItems((list) => list.map((i) => (i.id === item.id || (item.payeeId && i.payeeId === item.payeeId) ? { ...i, ...renamed } : i)));
      }
      if (!cat) return flash(`✏️ C'est noté : ${payeeName}`);
      setAnim("out");
      const res = await classifyAction(item.id, cat.id);
      const gone = new Set([item.id, ...res.similar]);
      setItems((list) => list.filter((i) => !gone.has(i.id)));
      setDone((d) => d + gone.size);
      setStreak((s) => s + 1);
      setAnim("in");
      flash(`🔎 ${payeeName} → ${cat.icon} ${cat.name}${res.similar.length ? `, +${res.similar.length} autre(s)` : ""} ✨`);
    });
  }

  const skip = useCallback(() => {
    if (!current) return;
    void skipAction(current.id);
    setItems((list) => [...list.slice(1), list[0]]);
    setStreak(0);
    setEditingPayee(false);
    setReminding(false);
  }, [current]);

  function flag() {
    if (!current) return;
    const item = current;
    startTransition(async () => {
      await flagAction(item.id, flagNote);
      setItems((list) => list.filter((i) => i.id !== item.id));
      setFlagging(false);
      setFlagNote("");
      flash("⚠️ Mise de côté dans « À vérifier »");
    });
  }

  function savePayee() {
    if (!current || !payeeDraft.trim()) return setEditingPayee(false);
    const item = current;
    startTransition(async () => {
      const p = await renameTxPayeeAction(item.id, payeeDraft);
      // Toutes les cartes de l'ancien tiers passent sous le nouveau nom.
      const renamed = { payeeId: p.id, payeeName: p.name, payeeIcon: null, payeeRenamed: true };
      setItems((list) => list.map((i) => (i.id === item.id || (item.payeeId && i.payeeId === item.payeeId) ? { ...i, ...renamed } : i)));
      setEditingPayee(false);
      if (p.lines > 1) flash(`✏️ ${p.lines} lignes passent sous « ${p.name} »`);
    });
  }

  // Raccourcis clavier : Entrée = accepter la suggestion, 1-9 = catégorie, → ou S = passer.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (editingPayee || flagging || (e.target as HTMLElement).tagName === "INPUT") return;
      if (e.key === "Enter" && suggested) pick(suggested);
      else if (e.key === "ArrowRight" || e.key.toLowerCase() === "s") skip();
      else if (/^[1-9]$/.test(e.key)) {
        const c = ordered[Number(e.key) - 1];
        if (c) pick(c);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pick, skip, suggested, ordered, editingPayee, flagging]);

  // File locale épuisée mais il en reste côté serveur : on recharge.
  useEffect(() => {
    if (items.length === 0 && total > 0) router.refresh();
  }, [items.length, total, router]);

  if (!current) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <div className="animate-pop text-8xl">🎉</div>
        <h1 className="text-3xl font-black">Tout est rangé !</h1>
        <p className="max-w-sm text-slate-500">
          {done > 0 ? `${done} ligne${done > 1 ? "s" : ""} classée${done > 1 ? "s" : ""} pendant cette session. ` : ""}
          Moola s&apos;occupera des prochaines tout seul autant que possible.
        </p>
        <div className="flex gap-2">
          <Link href="/app/lignes" className="rounded-2xl bg-violet-600 px-5 py-3 font-bold text-white transition hover:scale-105">Voir mes lignes</Link>
          <Link href="/app/regles" className="rounded-2xl bg-white px-5 py-3 font-bold text-violet-700 shadow transition hover:scale-105">Mes règles</Link>
        </div>
      </div>
    );
  }

  const icon = current.payeeIcon ?? suggested?.icon ?? (current.amountCents > 0 ? "💰" : "🧾");
  const ruleHref = `/app/regles?nouvelle=1&libelle=${encodeURIComponent((current.payeeName ?? "").split(" ")[0] ?? "")}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">À trier 📥</h1>
        <div className="flex items-center gap-3 text-sm font-bold">
          {streak >= 3 && <span className="animate-pop rounded-full bg-orange-100 px-3 py-1 text-orange-600">🔥 {streak} d&apos;affilée</span>}
          <span className="text-slate-500">{remaining} restante{remaining > 1 ? "s" : ""}</span>
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-violet-100">
        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-500" style={{ width: `${progress}%` }} />
      </div>

      <div
        key={current.id}
        className={`grid gap-6 rounded-3xl bg-white p-6 shadow-xl shadow-violet-100 transition-all duration-200 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:p-8 ${anim === "out" ? "translate-x-8 opacity-0" : "animate-pop"}`}
      >
        {/* Colonne gauche : la ligne et la suggestion */}
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex items-start gap-4">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-violet-50 text-5xl">{icon}</span>
            <div className="min-w-0 flex-1">
              {editingPayee ? (
                <form onSubmit={(e) => { e.preventDefault(); savePayee(); }}>
                  <input
                    autoFocus
                    value={payeeDraft}
                    onChange={(e) => setPayeeDraft(e.target.value)}
                    onBlur={savePayee}
                    className="w-full rounded-xl border-2 border-violet-200 px-3 py-1 text-2xl font-black outline-none focus:border-violet-500"
                  />
                </form>
              ) : (
                <button
                  onClick={() => { setPayeeDraft(current.payeeName ?? ""); setEditingPayee(true); }}
                  className="group flex max-w-full items-center gap-2 text-left text-2xl font-black"
                  title="Corriger le tiers"
                >
                  <span className="truncate">{current.payeeName ?? current.rawLabel}</span>
                  {current.payeeRenamed && <RenamedBadge rawLabel={current.rawLabel} />}
                  <Pencil className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-violet-500" />
                </button>
              )}
              <MemoField
                txId={current.id}
                memo={current.memo}
                size="lg"
                onSaved={(memo) => { const it = current; setItems((list) => list.map((i) => (i.id === it.id ? { ...i, memo } : i))); }}
              />
              <p className="truncate text-sm text-slate-400" title={current.rawLabel}>{current.rawLabel}</p>
              <p className="mt-1 flex items-center gap-1 text-sm text-slate-500"><span className="capitalize">{formatDay(current.bookingDate)}</span> · <BankLogo logo={current.accountLogo} icon="🏦" size="xs" /> {current.accountName}</p>
            </div>
          </div>

          <p className={`text-5xl font-black tracking-tight ${current.amountCents > 0 ? "text-green-600" : ""}`}>
            {current.amountCents > 0 ? "+" : ""}{formatCents(current.amountCents)}
          </p>

          {current.alertReason && current.alertReason !== "manual" && (
            <div className="-mt-2"><AlertBadge reason={current.alertReason} /></div>
          )}

          {suggested ? (
            <div className="space-y-3 rounded-2xl bg-gradient-to-r from-violet-50 to-fuchsia-50 p-5">
              <p className="flex items-start gap-2 text-lg font-bold">
                <Wand2 className="mt-1 h-5 w-5 shrink-0 text-violet-500" />
                <span>
                  {current.suggestion?.reason === "merchant"
                    ? <>Ce ne serait pas un achat chez {current.payeeName} ?</>
                    : current.suggestion?.reason === "similar"
                      ? <>Comme d&apos;habitude ?</>
                      : <>On dirait que c&apos;est…</>}
                </span>
              </p>
              <button
                onClick={() => pick(suggested)}
                disabled={pending}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 px-4 py-3 text-lg font-bold text-white transition hover:scale-[1.02] active:scale-95 disabled:opacity-50"
              >
                <Check className="h-5 w-5" /> Oui, {suggested.icon} {suggested.name}
                <kbd className="ml-2 rounded-md bg-white/20 px-1.5 text-xs">Entrée</kbd>
              </button>
            </div>
          ) : (
            <p className="rounded-2xl bg-amber-50 p-5 font-bold text-amber-700">🤔 Pas d&apos;idée pour celle-ci, choisis une catégorie à droite.</p>
          )}

          {(reminding || current.reminderNote || looksLikeBankFee(current.rawLabel, current.amountCents)) && (
            <ReminderPanel
              key={`r-${current.id}`}
              txId={current.id}
              rawLabel={current.rawLabel}
              amountCents={current.amountCents}
              r={current}
              startOpen={reminding && !current.reminderNote}
              onDone={(m, next) => {
                const it = current;
                setItems((list) => list.map((i) => (i.id === it.id ? { ...i, ...next, reminderDoneAt: next.reminderDoneAt ? new Date() : null } : i)));
                setReminding(false);
                flash(m);
              }}
            />
          )}

          <IdentifyPanel key={current.id} txId={current.id} rawLabel={current.rawLabel} categories={categories} onApply={applyIdentified} disabled={pending} />

          {flagging && (
            <form onSubmit={(e) => { e.preventDefault(); flag(); }} className="animate-pop space-y-2 rounded-2xl bg-amber-50 p-4">
              <p className="font-bold text-amber-800">⚠️ Ligne inexpliquée</p>
              <input
                autoFocus
                value={flagNote}
                onChange={(e) => setFlagNote(e.target.value)}
                placeholder="Une note ? (ex : je ne reconnais pas ce débit)"
                maxLength={200}
                className="w-full rounded-xl border-2 border-amber-200 bg-white px-3 py-2 outline-none focus:border-amber-500"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setFlagging(false)} className="rounded-xl px-3 py-2 font-bold text-slate-500 hover:bg-white">Annuler</button>
                <button disabled={pending} className="flex-1 rounded-xl bg-amber-500 py-2 font-bold text-white transition hover:bg-amber-600 disabled:opacity-50">Mettre de côté</button>
              </div>
            </form>
          )}

          <div className="mt-auto flex items-center justify-between gap-3 text-sm">
            <Link href={ruleHref} className="font-bold text-violet-600 hover:underline">⚙️ Créer une règle</Link>
            <button onClick={() => setReminding(true)} className="font-bold text-sky-600 hover:text-sky-700">🔔 Rappel</button>
            <button onClick={() => setFlagging(true)} className="font-bold text-amber-600 hover:text-amber-700">⚠️ Inexpliquée</button>
            <button onClick={skip} className="flex items-center gap-1 font-bold text-slate-400 hover:text-slate-600">
              Plus tard <SkipForward className="h-4 w-4" /> <kbd className="text-xs">→</kbd>
            </button>
          </div>
        </div>

        {/* Colonne droite : toutes les catégories */}
        <div className="min-w-0 lg:border-l lg:border-slate-100 lg:pl-8">
          <p className="mb-3 text-sm font-bold text-slate-500">{suggested ? "Sinon, c'est…" : "C'est quoi ?"}</p>
          <CategoryGrid categories={ordered} onPick={pick} highlight={suggested?.id} disabled={pending} showShortcuts wide />
        </div>
      </div>

      <p className="hidden text-center text-xs text-slate-400 sm:block">
        Raccourcis : <kbd>Entrée</kbd> accepter · <kbd>1</kbd>-<kbd>9</kbd> catégorie · <kbd>→</kbd> plus tard
      </p>

      {toast && (
        <div className="animate-pop fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-slate-900 px-5 py-3 font-bold text-white shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}

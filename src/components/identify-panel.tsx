"use client";

import { ExternalLink, Search } from "lucide-react";
import { useState, useTransition } from "react";
import { identifyAction } from "@/app/app/brain-actions";
import type { Cat } from "@/components/category-grid";
import { searchUrl } from "@/lib/search-url";

type Found = Awaited<ReturnType<typeof identifyAction>>;
const CONFIDENCE = { high: "J'en suis presque sûr", medium: "C'est probable", low: "Piste à vérifier" };
const STEPS = ["Je cherche sur Internet…", "Je compare les pistes…", "Je vérifie avec le montant…"];

/**
 * Bouton « 🔎 C'est quoi ? » : Claude cherche le commerce derrière un libellé obscur
 * et propose de renommer le tiers et de ranger la ligne en un clic.
 */
export function IdentifyPanel({
  txId,
  rawLabel,
  categories,
  onApply,
  disabled,
}: {
  txId: string;
  rawLabel: string;
  categories: Cat[];
  onApply: (name: string | null, category: Cat | null) => void;
  disabled?: boolean;
}) {
  const [res, setRes] = useState<Found | null>(null);
  const [step, setStep] = useState(0);
  const [pending, startTransition] = useTransition();

  function run() {
    setRes(null);
    setStep(0);
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 5000);
    startTransition(async () => {
      try {
        setRes(await identifyAction(txId));
      } catch {
        setRes({ ok: false, reason: "error" });
      } finally {
        clearInterval(timer);
      }
    });
  }

  const google = (
    <a href={searchUrl(rawLabel)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-violet-600">
      Chercher moi-même sur Google <ExternalLink className="h-3.5 w-3.5" />
    </a>
  );

  if (pending) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-sky-50 p-4 font-bold text-sky-800">
        <Search className="h-5 w-5 animate-pulse" /> {STEPS[step]}
      </div>
    );
  }

  if (!res) {
    return (
      <button
        type="button"
        onClick={run}
        disabled={disabled}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-sky-200 bg-sky-50 px-4 py-3 font-bold text-sky-800 transition hover:border-sky-400 hover:bg-sky-100 disabled:opacity-50"
      >
        🔎 Ça ne me dit rien <span className="font-normal text-sky-600">· Moola cherche sur Internet</span>
      </button>
    );
  }

  if (!res.ok) {
    return (
      <div className="space-y-2 rounded-2xl bg-slate-50 p-4">
        <p className="font-bold text-slate-700">
          {res.reason === "not_configured" ? "🔌 La recherche automatique n'est pas encore branchée." : "😕 La recherche n'a pas abouti."}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          {res.reason === "error" && <button onClick={run} className="text-sm font-bold text-violet-600">Réessayer</button>}
          {google}
        </div>
      </div>
    );
  }

  const r = res.result;
  const cat = r.categoryId ? categories.find((c) => c.id === r.categoryId) ?? null : null;
  return (
    <div className="animate-pop space-y-3 rounded-2xl bg-sky-50 p-4">
      {r.found && r.name ? (
        <>
          <p className="text-sm font-bold text-sky-700">🔎 {CONFIDENCE[r.confidence]} :</p>
          <p className="text-xl font-black">{r.name}</p>
        </>
      ) : (
        <p className="font-bold text-slate-700">🤷 Pas de piste solide sur Internet.</p>
      )}
      <p className="text-sm text-slate-600">{r.what}</p>
      {r.sources.length > 0 && (
        <ul className="space-y-1">
          {r.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-xs font-bold text-sky-700 hover:underline">
                <ExternalLink className="h-3 w-3 shrink-0" /> <span className="truncate">{s.title || new URL(s.url).hostname}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {r.found && r.name && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onApply(r.name, cat)}
          className="w-full rounded-2xl bg-sky-600 px-4 py-3 font-bold text-white shadow transition hover:bg-sky-700 disabled:opacity-50"
        >
          ✓ Oui, c&apos;est « {r.name} »{cat ? ` → ${cat.icon} ${cat.name}` : ""}
        </button>
      )}
      <div className="flex flex-wrap items-center gap-4">{google}</div>
    </div>
  );
}

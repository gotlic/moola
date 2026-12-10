"use client";

import { Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { importCsv, type ImportResult } from "./actions";

export function CsvImport({ accounts }: { accounts: { id: string; label: string }[] }) {
  const [target, setTarget] = useState(accounts[0]?.id ?? "new");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const input = "w-full rounded-xl border-2 border-violet-100 px-3 py-2 outline-none focus:border-violet-500";

  return (
    <form
      ref={formRef}
      action={(fd) =>
        startTransition(async () => {
          const res = await importCsv(fd);
          setResult(res);
          if (res.ok) formRef.current?.reset();
        })
      }
      className="mt-3 space-y-3"
    >
      <select name="accountId" value={target} onChange={(e) => setTarget(e.target.value)} className={input}>
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        <option value="new">➕ Nouveau compte…</option>
      </select>
      {target === "new" && (
        <div className="grid grid-cols-2 gap-2">
          <input name="newName" placeholder="Nom (ex : Compte joint)" className={input} required />
          <input name="newBank" placeholder="Banque" className={input} required />
        </div>
      )}
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-violet-200 p-6 text-violet-600 transition hover:bg-violet-50">
        <Upload className="h-6 w-6" />
        <span className="text-sm font-bold">Choisir un fichier .csv</span>
        <input type="file" name="file" accept=".csv,text/csv" required className="text-xs text-slate-500" />
      </label>
      <button disabled={pending} className="w-full rounded-xl bg-violet-600 py-3 font-bold text-white transition hover:bg-violet-700 disabled:opacity-50">
        {pending ? "Import en cours…" : "Importer 📥"}
      </button>
      {result && (
        <p className={`animate-pop rounded-xl p-3 text-sm font-bold ${result.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
          {result.ok
            ? `${result.added} nouvelles lignes 🎉${result.duplicates ? ` · ${result.duplicates} déjà connues` : ""}${result.skipped ? ` · ${result.skipped} illisibles` : ""}`
            : result.error}
        </p>
      )}
    </form>
  );
}

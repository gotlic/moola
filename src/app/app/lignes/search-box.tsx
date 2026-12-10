"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/** Recherche instantanée sur le libellé et le tiers, gardée dans l'URL (?q=). */
export function SearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(params.get("q") ?? "");
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function push(next: string) {
    const sp = new URLSearchParams(params.toString());
    if (next.trim()) sp.set("q", next.trim());
    else sp.delete("q");
    const qs = sp.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  function onChange(next: string) {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => push(next), 300);
  }

  return (
    <div className="relative w-full max-w-md">
      <Search className={`pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 ${pending ? "animate-pulse text-violet-500" : "text-slate-400"}`} />
      <input
        type="text"
        inputMode="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") onChange(""); }}
        placeholder="Chercher : Netflix, EDF, loyer…"
        aria-label="Chercher dans les libellés et les tiers"
        className="w-full rounded-2xl border-2 border-violet-100 bg-white py-3 pl-12 pr-10 font-semibold outline-none transition focus:border-violet-500"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Effacer" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-violet-50 hover:text-violet-600">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

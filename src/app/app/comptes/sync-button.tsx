"use client";

import { RefreshCw } from "lucide-react";
import { useState, useTransition } from "react";
import { syncNow } from "./actions";

export function SyncButton() {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      {msg && <span className="animate-pop text-sm font-bold text-green-700">{msg}</span>}
      <button
        onClick={() =>
          startTransition(async () => {
            const { added } = await syncNow();
            setMsg(added ? `+${added} lignes ✨` : "Tout est à jour 👌");
          })
        }
        disabled={pending}
        className="flex items-center gap-2 rounded-2xl bg-violet-600 px-4 py-2 font-bold text-white transition hover:scale-105 disabled:opacity-60"
      >
        <RefreshCw className={`h-4 w-4 ${pending ? "animate-spin" : ""}`} />
        Synchroniser
      </button>
    </div>
  );
}

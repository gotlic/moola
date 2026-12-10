const LABELS = {
  manual: "Inexpliquée",
  duplicate: "Doublon possible",
  unusual: "Montant inhabituel",
  new_large: "Gros montant, nouveau tiers",
} as const;

export type AlertReason = keyof typeof LABELS;

export const alertLabel = (r: AlertReason) => LABELS[r];

export function AlertBadge({ reason, note }: { reason: AlertReason; note?: string | null }) {
  return (
    <span
      title={note ?? undefined}
      className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800"
    >
      ⚠️ {LABELS[reason]}
    </span>
  );
}

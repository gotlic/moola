/** Petit signe : ce nom de tiers a été choisi par toi, ce n'est pas l'intitulé de la banque. */
export function RenamedBadge({ rawLabel }: { rawLabel: string }) {
  return (
    <span
      title={`Nom choisi par toi. Intitulé d'origine : ${rawLabel}`}
      aria-label={`Renommé. Intitulé d'origine : ${rawLabel}`}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-600"
    >
      ✏️ renommé
    </span>
  );
}

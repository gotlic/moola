/** Logo officiel de la banque, ou l'emoji du compte s'il n'y en a pas. */
const SIZES = {
  xs: "h-4 w-4 rounded",
  md: "h-8 w-8 rounded-lg p-0.5",
  lg: "h-12 w-12 rounded-2xl p-1.5",
};
const EMOJI = { xs: "text-xs", md: "text-xl", lg: "text-2xl" };

export function BankLogo({ logo, icon, bankName, size = "md" }: { logo: string | null; icon: string; bankName?: string; size?: keyof typeof SIZES }) {
  if (logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={logo} alt={bankName ?? ""} loading="lazy" className={`${SIZES[size]} shrink-0 bg-white object-contain ${size === "xs" ? "" : "shadow-sm ring-1 ring-slate-100"}`} />
    );
  }
  return size === "lg" ? (
    <span className={`flex ${SIZES.lg} items-center justify-center bg-violet-100 ${EMOJI.lg}`}>{icon}</span>
  ) : (
    <span className={EMOJI[size]}>{icon}</span>
  );
}

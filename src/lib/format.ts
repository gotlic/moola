const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const formatCents = (cents: number) => eur.format(cents / 100);
export const formatDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
export const maskIban = (iban?: string | null) => (iban ? `${iban.slice(0, 4)} •••• ${iban.slice(-4)}` : null);

/** expense : dépenses, income : revenus, both : les deux (ex. Santé : soins et remboursements). */
export type CategoryKind = "expense" | "income" | "both";
export const CATEGORY_KINDS = ["expense", "income", "both"] as const;
export const KIND_LABEL: Record<CategoryKind, { short: string; long: string; icon: string }> = {
  expense: { short: "Dépense", long: "Dépenses", icon: "💸" },
  income: { short: "Revenu", long: "Revenus", icon: "💰" },
  both: { short: "Les deux", long: "Dépenses et remboursements", icon: "↕️" },
};

export type CategorySeed = {
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
};

export const DEFAULT_CATEGORIES: CategorySeed[] = [
  { name: "Courses", icon: "🛒", color: "#22c55e", kind: "expense" },
  { name: "Restaurants", icon: "🍔", color: "#f97316", kind: "expense" },
  { name: "Transport", icon: "🚗", color: "#3b82f6", kind: "expense" },
  { name: "Logement", icon: "🏠", color: "#8b5cf6", kind: "expense" },
  { name: "Factures", icon: "💡", color: "#eab308", kind: "expense" },
  { name: "Santé", icon: "💊", color: "#ef4444", kind: "both" },
  { name: "Loisirs", icon: "🎉", color: "#ec4899", kind: "expense" },
  { name: "Shopping", icon: "🛍️", color: "#14b8a6", kind: "expense" },
  { name: "Abonnements", icon: "📺", color: "#6366f1", kind: "expense" },
  { name: "Voyages", icon: "✈️", color: "#0ea5e9", kind: "expense" },
  { name: "Salaire", icon: "💰", color: "#16a34a", kind: "income" },
  { name: "Remboursements", icon: "↩️", color: "#64748b", kind: "income" },
];

export const PALETTE = [
  "#22c55e", "#f97316", "#3b82f6", "#8b5cf6", "#eab308", "#ef4444",
  "#ec4899", "#14b8a6", "#6366f1", "#0ea5e9", "#16a34a", "#64748b",
];

export const ICON_CHOICES = [
  "🛒", "🍔", "☕", "🍕", "🚗", "⛽", "🚆", "🚲", "🏠", "💡", "📱", "💊",
  "🏥", "🎉", "🎬", "🎮", "📚", "🎵", "🛍️", "👕", "💄", "🎁", "📺", "✈️",
  "🏖️", "🐶", "👶", "🎓", "🏋️", "⚽", "🔧", "🧾", "🏦", "💰", "💸", "↩️",
  "📈", "🐷", "❤️", "⭐",
];

export type CategorySeed = {
  name: string;
  icon: string;
  color: string;
};

export const DEFAULT_CATEGORIES: CategorySeed[] = [
  { name: "Courses", icon: "🛒", color: "#22c55e" },
  { name: "Restaurants", icon: "🍔", color: "#f97316" },
  { name: "Transport", icon: "🚗", color: "#3b82f6" },
  { name: "Logement", icon: "🏠", color: "#8b5cf6" },
  { name: "Factures", icon: "💡", color: "#eab308" },
  { name: "Santé", icon: "💊", color: "#ef4444" },
  { name: "Loisirs", icon: "🎉", color: "#ec4899" },
  { name: "Shopping", icon: "🛍️", color: "#14b8a6" },
  { name: "Abonnements", icon: "📺", color: "#6366f1" },
  { name: "Voyages", icon: "✈️", color: "#0ea5e9" },
  { name: "Salaire", icon: "💰", color: "#16a34a" },
  { name: "Remboursements", icon: "↩️", color: "#64748b" },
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

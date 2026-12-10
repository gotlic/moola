// Petit dictionnaire de marchands courants en France, pour proposer
// « Ce ne serait pas un achat chez … ? » dès la première ligne.
// `category` correspond au nom d'une catégorie par défaut.

export type Merchant = { name: string; patterns: string[]; category: string; icon?: string };

export const MERCHANTS: Merchant[] = [
  { name: "Carrefour", patterns: ["CARREFOUR"], category: "Courses", icon: "🛒" },
  { name: "Leclerc", patterns: ["LECLERC", "E.LECLERC"], category: "Courses", icon: "🛒" },
  { name: "Auchan", patterns: ["AUCHAN"], category: "Courses", icon: "🛒" },
  { name: "Lidl", patterns: ["LIDL"], category: "Courses", icon: "🛒" },
  { name: "Aldi", patterns: ["ALDI"], category: "Courses", icon: "🛒" },
  { name: "Intermarché", patterns: ["INTERMARCHE", "ITM "], category: "Courses", icon: "🛒" },
  { name: "Monoprix", patterns: ["MONOPRIX", "MONOP'"], category: "Courses", icon: "🛒" },
  { name: "Franprix", patterns: ["FRANPRIX"], category: "Courses", icon: "🛒" },
  { name: "Casino", patterns: ["CASINO", "GEANT CASINO"], category: "Courses", icon: "🛒" },
  { name: "Super U", patterns: ["SUPER U", "HYPER U", "MARCHE U", "U EXPRESS", "SYSTEME U"], category: "Courses", icon: "🛒" },
  { name: "Picard", patterns: ["PICARD"], category: "Courses", icon: "🧊" },
  { name: "Biocoop", patterns: ["BIOCOOP"], category: "Courses", icon: "🥕" },
  { name: "Uber Eats", patterns: ["UBER EATS", "UBEREATS", "UBER *EATS"], category: "Restaurants", icon: "🍔" },
  { name: "Deliveroo", patterns: ["DELIVEROO"], category: "Restaurants", icon: "🍔" },
  { name: "McDonald's", patterns: ["MCDONALD", "MC DONALD", "MCDO"], category: "Restaurants", icon: "🍔" },
  { name: "Burger King", patterns: ["BURGER KING"], category: "Restaurants", icon: "🍔" },
  { name: "Starbucks", patterns: ["STARBUCKS"], category: "Restaurants", icon: "☕" },
  { name: "Uber", patterns: ["UBER"], category: "Transport", icon: "🚗" },
  { name: "Bolt", patterns: ["BOLT.EU", "BOLT "], category: "Transport", icon: "🚗" },
  { name: "SNCF", patterns: ["SNCF", "OUIGO", "TGV INOUI"], category: "Transport", icon: "🚆" },
  { name: "RATP", patterns: ["RATP"], category: "Transport", icon: "🚇" },
  { name: "Navigo", patterns: ["NAVIGO", "IDF MOBILITES", "COMUTITRES"], category: "Transport", icon: "🚇" },
  { name: "TotalEnergies", patterns: ["TOTAL", "TOTALENERGIES"], category: "Transport", icon: "⛽" },
  { name: "Esso", patterns: ["ESSO"], category: "Transport", icon: "⛽" },
  { name: "Shell", patterns: ["SHELL"], category: "Transport", icon: "⛽" },
  { name: "Autoroute", patterns: ["VINCI AUTOROUTES", "SANEF", "APRR", "ASF "], category: "Transport", icon: "🛣️" },
  { name: "Netflix", patterns: ["NETFLIX"], category: "Abonnements", icon: "📺" },
  { name: "Spotify", patterns: ["SPOTIFY"], category: "Abonnements", icon: "🎵" },
  { name: "Disney+", patterns: ["DISNEY PLUS", "DISNEYPLUS", "DISNEY+"], category: "Abonnements", icon: "📺" },
  { name: "Canal+", patterns: ["CANAL+", "CANAL PLUS"], category: "Abonnements", icon: "📺" },
  { name: "Deezer", patterns: ["DEEZER"], category: "Abonnements", icon: "🎵" },
  { name: "Apple", patterns: ["APPLE.COM", "APPLE COM", "ITUNES"], category: "Abonnements", icon: "🍏" },
  { name: "Google", patterns: ["GOOGLE"], category: "Abonnements", icon: "🔎" },
  { name: "Amazon Prime", patterns: ["PRIME VIDEO", "AMAZON PRIME", "AMZN PRIME"], category: "Abonnements", icon: "📺" },
  { name: "Amazon", patterns: ["AMAZON", "AMZN"], category: "Shopping", icon: "📦" },
  { name: "Fnac", patterns: ["FNAC"], category: "Shopping", icon: "🛍️" },
  { name: "Darty", patterns: ["DARTY"], category: "Shopping", icon: "🛍️" },
  { name: "Decathlon", patterns: ["DECATHLON"], category: "Shopping", icon: "🏃" },
  { name: "Ikea", patterns: ["IKEA"], category: "Shopping", icon: "🛋️" },
  { name: "Leroy Merlin", patterns: ["LEROY MERLIN"], category: "Shopping", icon: "🔧" },
  { name: "Zara", patterns: ["ZARA"], category: "Shopping", icon: "👕" },
  { name: "Vinted", patterns: ["VINTED"], category: "Shopping", icon: "👕" },
  { name: "Orange", patterns: ["ORANGE SA", "ORANGE "], category: "Factures", icon: "📱" },
  { name: "Free", patterns: ["FREE MOBILE", "FREE TELECOM", "FREE PRO"], category: "Factures", icon: "📱" },
  { name: "SFR", patterns: ["SFR"], category: "Factures", icon: "📱" },
  { name: "Bouygues Telecom", patterns: ["BOUYGUES TEL", "BOUYGTEL"], category: "Factures", icon: "📱" },
  { name: "EDF", patterns: ["EDF"], category: "Factures", icon: "💡" },
  { name: "Engie", patterns: ["ENGIE"], category: "Factures", icon: "💡" },
  { name: "TotalEnergies Électricité", patterns: ["TOTALENERGIES ELEC", "TOTAL DIRECT ENERGIE"], category: "Factures", icon: "💡" },
  { name: "Pharmacie", patterns: ["PHARMACIE", "PHARMA "], category: "Santé", icon: "💊" },
  { name: "Doctolib", patterns: ["DOCTOLIB"], category: "Santé", icon: "🩺" },
  { name: "CPAM", patterns: ["CPAM", "ASSURANCE MALADIE", "AMELI"], category: "Santé", icon: "🏥" },
  { name: "Airbnb", patterns: ["AIRBNB"], category: "Voyages", icon: "🏖️" },
  { name: "Booking", patterns: ["BOOKING.COM", "BOOKING COM"], category: "Voyages", icon: "🏨" },
  { name: "Air France", patterns: ["AIR FRANCE", "AIRFRANCE"], category: "Voyages", icon: "✈️" },
  { name: "easyJet", patterns: ["EASYJET"], category: "Voyages", icon: "✈️" },
  { name: "Ryanair", patterns: ["RYANAIR"], category: "Voyages", icon: "✈️" },
  { name: "Cinéma", patterns: ["UGC", "PATHE", "GAUMONT", "MK2"], category: "Loisirs", icon: "🎬" },
  { name: "Steam", patterns: ["STEAM", "VALVE"], category: "Loisirs", icon: "🎮" },
  { name: "PlayStation", patterns: ["PLAYSTATION", "SONY INTERACTIVE"], category: "Loisirs", icon: "🎮" },
];

/** Cherche un marchand connu dans un libellé (déjà normalisé en majuscules sans accents). */
export function findMerchant(normalizedLabel: string): Merchant | null {
  const padded = ` ${normalizedLabel} `;
  for (const m of MERCHANTS) {
    for (const p of m.patterns) {
      const needle = p.endsWith(" ") ? ` ${p}` : p;
      if (padded.includes(needle)) return m;
    }
  }
  return null;
}

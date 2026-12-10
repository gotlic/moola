import { searchableLabel } from "@/lib/brain/clean";

/** Recherche web classique sur le libellé nettoyé (sans date ni numéro de carte), sans clé ni coût. */
export function searchUrl(rawLabel: string) {
  return `https://www.google.com/search?q=${encodeURIComponent(searchableLabel(rawLabel))}`;
}

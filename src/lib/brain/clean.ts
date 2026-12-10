// Transforme un libellé bancaire brut en nom lisible.
// « CB CARREFOUR MARKET 08/12 PARIS » → « Carrefour Market »

const PREFIXES = [
  /^(PAIEMENT|PAIEMT|ACHAT)\s+(PAR\s+)?(CB|CARTE)\s*/,
  /^CARTE\s+(X\d+\s+)?(\d{2}\/\d{2}(\/\d{2,4})?\s+)?/,
  /^CB\s*\*?\s*/,
  /^PRLV\s+(SEPA\s+)?/,
  /^PRELEVEMENT\s+(SEPA\s+)?(EUROPEEN\s+)?/,
  /^VIR(EMENT)?\s+(SEPA\s+)?(INST(ANTANE)?\s+)?(RECU\s+|EMIS\s+)?(DE\s+|VERS\s+|A\s+)?/,
  /^RETRAIT\s+(DAB\s+)?/,
  /^AVOIR\s+/,
  /^ECH\s+(PRET\s+)?/,
];

const NOISE = [
  /\b\d{2}\/\d{2}(\/\d{2,4})?\b/g, // dates
  /\bX{2,}\d+\b/g, // numéros de carte masqués
  /\bCB\s*\*?\d*\b/g,
  /\b\d{5,}\b/g, // longues références
  /\bREF\s*:?.*$/,
  /\bMOTIF\s*:?.*$/,
  /\bID\s*EMETTEUR.*$/,
  /\bFACTURE\s+CARTE\b/g,
  /\bDU\s+\d{2}\d{2}\d{2}\b/g,
  /[*#]+/g,
];

const LOWER_WORDS = new Set(["de", "du", "des", "la", "le", "les", "et", "a", "au", "aux", "en", "sur"]);

export function normalize(s: string) {
  return s
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripLabel(raw: string, maxWords = 4): string {
  let s = normalize(raw);
  for (const p of PREFIXES) s = s.replace(p, "");
  for (const n of NOISE) s = s.replace(n, " ");
  s = s.replace(/[^A-Z0-9&' .-]/g, " ").replace(/\s+/g, " ").trim();
  // On garde au plus 4 mots : la suite est souvent une ville ou un code.
  return s
    .split(" ")
    .filter((w, i) => w && (i === 0 || !/^[\d.-]+$/.test(w)))
    .slice(0, maxWords)
    .join(" ");
}

/** Libellé sans dates, numéros de carte ni références : ce qu'on peut chercher sur Internet. */
export function searchableLabel(raw: string) {
  // En plus du nettoyage habituel : aucun bout de numéro de carte (X4521, *3464) ne sort.
  const s = stripLabel(raw, 8).replace(/\bX\d{3,}\b/g, " ").replace(/\s+/g, " ").trim();
  return s || normalize(raw).replace(/[X*]?\d{4,}/g, "").trim();
}

export function titleCase(s: string) {
  return s
    .toLowerCase()
    .split(" ")
    .map((w, i) => (i > 0 && LOWER_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export function cleanLabel(raw: string) {
  const s = stripLabel(raw);
  return s ? titleCase(s) : raw.trim();
}

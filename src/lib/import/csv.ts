// Lecture des relevés CSV exportés par les banques françaises
// (Crédit Mutuel, Boursobank, et la plupart des formats « Date ; Libellé ; Montant »).

export type ParsedLine = {
  bookingDate: string; // AAAA-MM-JJ
  amountCents: number; // négatif = dépense
  rawLabel: string;
};

export type ParseResult = { lines: ParsedLine[]; skipped: number };

/** Décode un fichier en UTF-8, ou en Windows-1252 si ce n'est pas de l'UTF-8 valide. */
export function decodeBytes(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  return text.replace(/^﻿/, "");
}

function splitRow(row: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (quoted) {
      if (ch === '"' && row[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/g, "");

const HEADERS = {
  date: ["date", "dateop", "dateoperation", "datedoperation", "datecomptable", "dateoperations"],
  label: ["libelle", "label", "libelleoperation", "description", "intitule", "operation", "libellesimplifie"],
  amount: ["montant", "amount", "montanteur", "montanteuros"],
  debit: ["debit", "debiteur", "debiteuros"],
  credit: ["credit", "crediteur", "crediteuros"],
};

function findCol(header: string[], names: string[]) {
  return header.findIndex((h) => names.includes(norm(h)));
}

/** "1 234,56" / "-12.5" / "12,50 €" → centimes. */
export function parseAmount(raw: string): number | null {
  let s = raw.replace(/[\s  €]/g, "").replace(/EUR$/i, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) {
    // Le dernier séparateur est le séparateur décimal.
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else {
    s = s.replace(",", ".");
  }
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

/** "31/12/2025", "31-12-25", "2025-12-31" → "2025-12-31". */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (!m) return null;
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${year}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export function parseBankCsv(text: string): ParseResult {
  const rows = text.split(/\r?\n/).filter((r) => r.trim() !== "");
  // On cherche la ligne d'en-tête dans les 15 premières lignes (certaines banques mettent un préambule).
  for (let h = 0; h < Math.min(rows.length, 15); h++) {
    for (const sep of [";", ",", "\t"]) {
      const header = splitRow(rows[h], sep);
      const date = findCol(header, HEADERS.date);
      const label = findCol(header, HEADERS.label);
      const amount = findCol(header, HEADERS.amount);
      const debit = findCol(header, HEADERS.debit);
      const credit = findCol(header, HEADERS.credit);
      if (date < 0 || label < 0 || (amount < 0 && debit < 0 && credit < 0)) continue;

      const lines: ParsedLine[] = [];
      let skipped = 0;
      for (const row of rows.slice(h + 1)) {
        const cells = splitRow(row, sep);
        const d = parseDate(cells[date] ?? "");
        let cents: number | null = null;
        if (amount >= 0) cents = parseAmount(cells[amount] ?? "");
        else {
          const deb = debit >= 0 ? parseAmount(cells[debit] ?? "") : null;
          const cred = credit >= 0 ? parseAmount(cells[credit] ?? "") : null;
          if (deb !== null) cents = -Math.abs(deb);
          else if (cred !== null) cents = Math.abs(cred);
        }
        const l = (cells[label] ?? "").replace(/\s+/g, " ").trim();
        if (!d || cents === null || !l) { skipped++; continue; }
        lines.push({ bookingDate: d, amountCents: cents, rawLabel: l });
      }
      return { lines, skipped };
    }
  }
  throw new Error("Format de fichier non reconnu : il faut au moins des colonnes Date, Libellé et Montant (ou Débit/Crédit).");
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeBytes, parseAmount, parseBankCsv, parseDate } from "@/lib/import/csv";

test("montants et dates au format français", () => {
  assert.equal(parseAmount("-1 234,56"), -123456);
  assert.equal(parseAmount("12,5 €"), 1250);
  assert.equal(parseAmount("1,234.50"), 123450);
  assert.equal(parseAmount(""), null);
  assert.equal(parseDate("05/01/2026"), "2026-01-05");
  assert.equal(parseDate("2026-01-05"), "2026-01-05");
  assert.equal(parseDate("5-1-26"), "2026-01-05");
});

test("format Crédit Mutuel (colonnes Débit / Crédit, Windows-1252)", () => {
  const csv = "Date;Date de valeur;Débit;Crédit;Libellé;Solde\r\n" +
    "02/12/2026;02/12/2026;-45,90;;CB CARREFOUR MARKET 01/12;1 254,10\r\n" +
    "01/12/2026;01/12/2026;;2 100,00;VIR SALAIRE DECEMBRE;1 300,00\r\n";
  const bytes = Uint8Array.from([...csv].map((c) => (c === "é" ? 0xe9 : c.charCodeAt(0))));
  const { lines, skipped } = parseBankCsv(decodeBytes(bytes));
  assert.equal(skipped, 0);
  assert.deepEqual(lines, [
    { bookingDate: "2026-12-02", amountCents: -4590, rawLabel: "CB CARREFOUR MARKET 01/12" },
    { bookingDate: "2026-12-01", amountCents: 210000, rawLabel: "VIR SALAIRE DECEMBRE" },
  ]);
});

test("format Boursobank (montant signé, guillemets)", () => {
  const csv = 'dateOp;dateVal;label;category;categoryParent;supplierFound;amount;comment;accountNum;accountLabel;accountbalance\n' +
    '2026-12-03;2026-12-03;"CARTE 02/12/26 UBER *TRIP";"Taxis";"Transports";"uber";-18,40;;00040;"BoursoBank";512,30\n' +
    '2026-12-01;2026-12-01;"VIR INST M. DUPONT";"Virements reçus";"Virements";;"1 000,00";;00040;"BoursoBank";530,70\n';
  const { lines } = parseBankCsv(csv);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].amountCents, -1840);
  assert.equal(lines[0].rawLabel, "CARTE 02/12/26 UBER *TRIP");
  assert.equal(lines[1].amountCents, 100000);
});

test("fichier non reconnu", () => {
  assert.throws(() => parseBankCsv("foo;bar\n1;2"), /non reconnu/);
});

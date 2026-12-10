import "server-only";
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import type { BankProvider, ProviderTransaction } from "./types";

const BASE = "https://api.enablebanking.com";

const b64url = (input: string | Buffer) => Buffer.from(input).toString("base64url");

function loadPrivateKey(): string {
  if (process.env.ENABLEBANKING_PRIVATE_KEY) return process.env.ENABLEBANKING_PRIVATE_KEY.replace(/\\n/g, "\n");
  if (process.env.ENABLEBANKING_PRIVATE_KEY_PATH) return readFileSync(process.env.ENABLEBANKING_PRIVATE_KEY_PATH, "utf8");
  throw new Error("Clé privée Enable Banking absente");
}

/** JWT RS256 signé avec la clé de l'application (durée max autorisée : 24 h). */
export function makeJwt(appId: string, privateKey: string, now = Math.floor(Date.now() / 1000)) {
  const header = b64url(JSON.stringify({ typ: "JWT", alg: "RS256", kid: appId }));
  const payload = b64url(
    JSON.stringify({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: now, exp: now + 3600 }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  return `${header}.${payload}.${b64url(signer.sign(privateKey))}`;
}

type EbTransaction = {
  entry_reference?: string | null;
  transaction_id?: string | null;
  transaction_amount: { amount: string; currency: string };
  credit_debit_indicator: "CRDT" | "DBIT";
  status?: string;
  booking_date?: string | null;
  value_date?: string | null;
  transaction_date?: string | null;
  remittance_information?: string[] | null;
  creditor?: { name?: string | null } | null;
  debtor?: { name?: string | null } | null;
};

export function mapTransaction(t: EbTransaction): ProviderTransaction | null {
  const date = t.booking_date ?? t.value_date ?? t.transaction_date;
  if (!date) return null;
  const cents = Math.round(Math.abs(parseFloat(t.transaction_amount.amount)) * 100);
  const isDebit = t.credit_debit_indicator === "DBIT";
  const counterparty = (isDebit ? t.creditor?.name : t.debtor?.name) ?? undefined;
  const label = (t.remittance_information ?? []).join(" ").replace(/\s+/g, " ").trim() || counterparty || "Opération";
  return {
    externalRef: t.entry_reference ?? t.transaction_id ?? undefined,
    bookingDate: date.slice(0, 10),
    amountCents: isDebit ? -cents : cents,
    currency: t.transaction_amount.currency,
    rawLabel: label,
    counterparty,
  };
}

export class EnableBankingProvider implements BankProvider {
  readonly id = "enablebanking";

  constructor(
    private appId = process.env.ENABLEBANKING_APP_ID!,
    private privateKey = loadPrivateKey(),
  ) {}

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(BASE + path, {
      ...init,
      headers: {
        Authorization: `Bearer ${makeJwt(this.appId, this.privateKey)}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Enable Banking ${res.status} sur ${path.split("?")[0]} : ${body.slice(0, 300)}`);
    }
    return res.json() as Promise<T>;
  }

  async listBanks(country: string) {
    const data = await this.call<{
      aspsps: { name: string; country: string; logo?: string; maximum_consent_validity?: number; psu_types?: string[] }[];
    }>(`/aspsps?country=${encodeURIComponent(country)}&psu_type=personal`);
    return data.aspsps.map((a) => ({
      name: a.name,
      country: a.country,
      logo: a.logo,
      maxConsentDays: a.maximum_consent_validity ? Math.floor(a.maximum_consent_validity / 86400) : undefined,
    }));
  }

  async startAuth(input: { bank: string; country: string; state: string; redirectUrl: string; validUntil: Date }) {
    return this.call<{ url: string }>("/auth", {
      method: "POST",
      body: JSON.stringify({
        access: { valid_until: input.validUntil.toISOString() },
        aspsp: { name: input.bank, country: input.country },
        state: input.state,
        redirect_url: input.redirectUrl,
        psu_type: "personal",
      }),
    });
  }

  async completeAuth(code: string) {
    const s = await this.call<{
      session_id: string;
      access: { valid_until: string };
      accounts: { uid: string; name?: string | null; product?: string | null; currency?: string; account_id?: { iban?: string | null } }[];
    }>("/sessions", { method: "POST", body: JSON.stringify({ code }) });
    return {
      sessionId: s.session_id,
      validUntil: new Date(s.access.valid_until),
      accounts: s.accounts.map((a) => ({
        externalId: a.uid,
        name: a.name || a.product || "Compte",
        iban: a.account_id?.iban ?? undefined,
        currency: a.currency ?? "EUR",
      })),
    };
  }

  async getBalanceCents(accountId: string) {
    const data = await this.call<{ balances: { balance_amount: { amount: string }; balance_type: string }[] }>(
      `/accounts/${encodeURIComponent(accountId)}/balances`,
    );
    // Préférence : solde comptable clôturé (CLBD), puis disponible (CLAV), puis le premier venu.
    const pick =
      data.balances.find((b) => b.balance_type === "CLBD") ??
      data.balances.find((b) => b.balance_type === "CLAV") ??
      data.balances[0];
    return pick ? Math.round(parseFloat(pick.balance_amount.amount) * 100) : null;
  }

  async getTransactions(accountId: string, dateFrom: string) {
    const out: ProviderTransaction[] = [];
    let continuation: string | undefined;
    for (let page = 0; page < 50; page++) {
      const qs = new URLSearchParams({ date_from: dateFrom });
      if (continuation) qs.set("continuation_key", continuation);
      const data = await this.call<{ transactions: EbTransaction[]; continuation_key?: string | null }>(
        `/accounts/${encodeURIComponent(accountId)}/transactions?${qs}`,
      );
      for (const t of data.transactions) {
        if (t.status && t.status !== "BOOK") continue; // on ignore les opérations en attente
        const mapped = mapTransaction(t);
        if (mapped) out.push(mapped);
      }
      continuation = data.continuation_key ?? undefined;
      if (!continuation) break;
    }
    return out;
  }
}

export function isEnableBankingConfigured() {
  return Boolean(
    process.env.ENABLEBANKING_APP_ID &&
      (process.env.ENABLEBANKING_PRIVATE_KEY || process.env.ENABLEBANKING_PRIVATE_KEY_PATH),
  );
}

// Contrat commun à tous les fournisseurs d'accès bancaire (Enable Banking aujourd'hui,
// Linxo, Powens ou Bridge demain) : le reste de l'appli ne connaît que cette interface.

export type Bank = { name: string; country: string; logo?: string; maxConsentDays?: number };

export type ProviderAccount = {
  externalId: string;
  name: string;
  iban?: string;
  currency: string;
};

export type ProviderTransaction = {
  externalRef?: string;
  bookingDate: string; // AAAA-MM-JJ
  amountCents: number; // négatif = dépense
  currency: string;
  rawLabel: string;
  counterparty?: string;
};

export interface BankProvider {
  readonly id: string;
  listBanks(country: string): Promise<Bank[]>;
  startAuth(input: {
    bank: string;
    country: string;
    state: string;
    redirectUrl: string;
    validUntil: Date;
  }): Promise<{ url: string }>;
  completeAuth(code: string): Promise<{
    sessionId: string;
    validUntil: Date;
    accounts: ProviderAccount[];
  }>;
  getBalanceCents(accountId: string): Promise<number | null>;
  getTransactions(accountId: string, dateFrom: string): Promise<ProviderTransaction[]>;
}

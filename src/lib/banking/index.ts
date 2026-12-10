import "server-only";
import { EnableBankingProvider, isEnableBankingConfigured } from "./enablebanking";
import type { BankProvider } from "./types";

export function getProvider(): BankProvider | null {
  return isEnableBankingConfigured() ? new EnableBankingProvider() : null;
}

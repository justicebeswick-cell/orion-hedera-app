import { ACCOUNT_RE } from "./hedera";

export type OnRampProviderId = "banxa" | "transak" | "alchemypay";

export type OnRampBuildParams = {
  accountId: string;
  fiatAmount: number;
  fiatCurrency?: "USD";
};

export type OnRampProvider = {
  id: OnRampProviderId;
  name: string;
  badge: string;
  paymentMethods: readonly string[];
  estimatedFeePct: number;
  minUsd: number;
  maxUsd: number;
  tradeoff: string;
  buildUrl: (params: OnRampBuildParams) => string;
};

/** Default provider — change this single ID to swap Orion's default fiat on-ramp. */
export const DEFAULT_ONRAMP_ID: OnRampProviderId = "banxa";

const env = (key: string): string => {
  const val = (import.meta.env as Record<string, string | undefined>)[key];
  return typeof val === "string" ? val.trim() : "";
};

export const ONRAMP_PROVIDERS: readonly OnRampProvider[] = [
  {
    id: "banxa",
    name: "Banxa",
    badge: "Recommended",
    paymentMethods: ["Apple Pay", "Google Pay", "Card", "Bank transfer"],
    estimatedFeePct: 0.03,
    minUsd: 20,
    maxUsd: 10000,
    tradeoff: "Widely used across Hedera wallets with native 0.0 account support; bank transfer is cheapest while cards cost more.",
    buildUrl: ({ accountId, fiatAmount, fiatCurrency = "USD" }) => {
      const sub = env("VITE_BANXA_SUBDOMAIN");
      const host = sub ? `https://${sub}.banxa.com/` : "https://checkout.banxa.com/";
      const url = new URL(host);
      url.searchParams.set("coinType", "HBAR");
      url.searchParams.set("blockchain", "HBAR");
      url.searchParams.set("fiatType", fiatCurrency);
      url.searchParams.set("fiatAmount", String(fiatAmount));
      if (ACCOUNT_RE.test(accountId)) url.searchParams.set("walletAddress", accountId);
      return url.toString();
    },
  },
  {
    id: "transak",
    name: "Transak",
    badge: "Global coverage",
    paymentMethods: ["Apple Pay", "Google Pay", "Card", "Bank transfer"],
    estimatedFeePct: 0.039,
    minUsd: 20,
    maxUsd: 10000,
    tradeoff: "Supports 160+ countries and local payment rails; card fees are slightly higher than bank transfers.",
    buildUrl: ({ accountId, fiatAmount, fiatCurrency = "USD" }) => {
      const url = new URL("https://global.transak.com/");
      const apiKey = env("VITE_TRANSAK_API_KEY");
      if (apiKey) url.searchParams.set("apiKey", apiKey);
      url.searchParams.set("productsAvailed", "BUY");
      url.searchParams.set("cryptoCurrencyCode", "HBAR");
      url.searchParams.set("network", "hedera");
      url.searchParams.set("fiatCurrency", fiatCurrency);
      url.searchParams.set("defaultFiatAmount", String(fiatAmount));
      if (ACCOUNT_RE.test(accountId)) {
        url.searchParams.set("walletAddress", accountId);
        url.searchParams.set("disableWalletAddressForm", "true");
      }
      return url.toString();
    },
  },
  {
    id: "alchemypay",
    name: "Alchemy Pay",
    badge: "Local rails",
    paymentMethods: ["Apple Pay", "Google Pay", "Card"],
    estimatedFeePct: 0.035,
    minUsd: 20,
    maxUsd: 5000,
    tradeoff: "Strong international mobile wallet support; narrower US state availability than Banxa.",
    buildUrl: ({ accountId, fiatAmount, fiatCurrency = "USD" }) => {
      const url = new URL("https://ramp.alchemypay.org/");
      const appId = env("VITE_ALCHEMYPAY_APP_ID");
      if (appId) url.searchParams.set("appId", appId);
      url.searchParams.set("crypto", "HBAR");
      url.searchParams.set("network", "HBAR");
      url.searchParams.set("fiat", fiatCurrency);
      url.searchParams.set("fiatAmount", String(fiatAmount));
      if (ACCOUNT_RE.test(accountId)) url.searchParams.set("address", accountId);
      return url.toString();
    },
  },
];

export function getOnRampProvider(id: OnRampProviderId = DEFAULT_ONRAMP_ID): OnRampProvider {
  return ONRAMP_PROVIDERS.find((p) => p.id === id) ?? ONRAMP_PROVIDERS[0]!;
}

export type AmountValidation =
  | { ok: true; amount: number }
  | { ok: false; error: string };

export function validateBuyAmount(raw: string, provider: OnRampProvider): AmountValidation {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: "Enter an amount in USD." };
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return { ok: false, error: "Enter a valid dollar amount." };
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Amount must be greater than $0." };
  if (amount < provider.minUsd) return { ok: false, error: `Minimum purchase with ${provider.name} is $${provider.minUsd}.` };
  if (amount > provider.maxUsd) return { ok: false, error: `Maximum purchase with ${provider.name} is $${provider.maxUsd.toLocaleString()}.` };
  return { ok: true, amount };
}

export type PurchaseEstimate = {
  fiatAmount: number;
  estimatedFeeUsd: number;
  networkFeeUsd: number;
  netUsd: number;
  estimatedHbar: number | null;
};

const HEDERA_NETWORK_FEE_USD = 0.01;

export function estimatePurchase(
  fiatAmount: number,
  hbarPriceUsd: number | null,
  provider: OnRampProvider,
): PurchaseEstimate {
  const estimatedFeeUsd = Number((fiatAmount * provider.estimatedFeePct).toFixed(2));
  const networkFeeUsd = HEDERA_NETWORK_FEE_USD;
  const netUsd = Math.max(0, Number((fiatAmount - estimatedFeeUsd - networkFeeUsd).toFixed(2)));
  const estimatedHbar = hbarPriceUsd && hbarPriceUsd > 0 ? netUsd / hbarPriceUsd : null;
  return { fiatAmount, estimatedFeeUsd, networkFeeUsd, netUsd, estimatedHbar };
}
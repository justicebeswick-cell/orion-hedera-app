import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  DEFAULT_ONRAMP_ID,
  ONRAMP_PROVIDERS,
  estimatePurchase,
  getOnRampProvider,
  validateBuyAmount,
} from "@/lib/onramp";
import { BuyHbar } from "@/components/buy-hbar";

vi.mock("@/lib/hedera", async (orig) => {
  const actual = await orig<typeof import("@/lib/hedera")>();
  return { ...actual, hbarUsdLive: vi.fn(async () => 0.25) };
});

describe("Fiat on-ramp providers", () => {
  it("defaults to Banxa and keeps MoonPay excluded", () => {
    expect(DEFAULT_ONRAMP_ID).toBe("banxa");
    expect(ONRAMP_PROVIDERS.map((p) => p.id)).toEqual(["banxa", "transak", "alchemypay"]);
  });

  it("prefills the user's Hedera wallet address and amount for each provider", () => {
    const banxa = new URL(getOnRampProvider("banxa").buildUrl({ accountId: "0.0.123456", fiatAmount: 100 }));
    expect(banxa.hostname).toBe("checkout.banxa.com");
    expect(banxa.searchParams.get("walletAddress")).toBe("0.0.123456");
    expect(banxa.searchParams.get("coinType")).toBe("HBAR");
    expect(banxa.searchParams.get("fiatAmount")).toBe("100");

    const transak = new URL(getOnRampProvider("transak").buildUrl({ accountId: "0.0.123456", fiatAmount: 250 }));
    expect(transak.hostname).toBe("global.transak.com");
    expect(transak.searchParams.get("walletAddress")).toBe("0.0.123456");
    expect(transak.searchParams.get("cryptoCurrencyCode")).toBe("HBAR");
    expect(transak.searchParams.get("defaultFiatAmount")).toBe("250");

    const alchemy = new URL(getOnRampProvider("alchemypay").buildUrl({ accountId: "0.0.123456", fiatAmount: 50 }));
    expect(alchemy.hostname).toBe("ramp.alchemypay.org");
    expect(alchemy.searchParams.get("address")).toBe("0.0.123456");
    expect(alchemy.searchParams.get("crypto")).toBe("HBAR");
  });

  it("validates empty, negative, non-numeric, and out-of-range amounts", () => {
    const provider = getOnRampProvider("banxa");
    expect(validateBuyAmount("", provider).ok).toBe(false);
    expect(validateBuyAmount("abc", provider).ok).toBe(false);
    expect(validateBuyAmount("-50", provider).ok).toBe(false);
    expect(validateBuyAmount("10", provider).ok).toBe(false);
    expect(validateBuyAmount("25000", provider).ok).toBe(false);
    expect(validateBuyAmount("100", provider)).toEqual({ ok: true, amount: 100 });
  });

  it("calculates estimated fees and HBAR received", () => {
    const est = estimatePurchase(100, 0.25, getOnRampProvider("banxa"));
    expect(est.estimatedFeeUsd).toBe(3);
    expect(est.netUsd).toBe(96.99);
    expect(est.estimatedHbar).toBeCloseTo(387.96, 2);
  });
});

describe("BuyHbar component", () => {
  it("shows prefilled checkout link, fees, estimated HBAR, and provider KYC disclaimer", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <BuyHbar id="0.0.123456" />
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/387\.96 ℏ/)).toBeInTheDocument();
    expect(screen.getByText(/Estimated provider fee/)).toBeInTheDocument();
    expect(screen.getByText(/identity verification \(KYC\)/i)).toBeInTheDocument();

    const cta = screen.getByRole("link", { name: /Continue to Banxa/i });
    expect(cta.getAttribute("href")).toContain("walletAddress=0.0.123456");

    // Switch provider to Transak and confirm URL and disclaimer update
    fireEvent.click(screen.getByRole("radio", { name: /Transak/i }));
    const transakCta = screen.getByRole("link", { name: /Continue to Transak/i });
    expect(transakCta.getAttribute("href")).toContain("global.transak.com");
    expect(transakCta.getAttribute("href")).toContain("walletAddress=0.0.123456");
  });
});
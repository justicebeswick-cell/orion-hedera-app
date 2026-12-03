import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FirstTimeTip } from "@/components/first-time-tip";
import { IncomingTokens } from "@/components/incoming-tokens";
import { ONBOARDING_KEY, dismissTip, isTipVisible, readOnboarding, skipAllTips } from "@/lib/onboarding";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, search, ...rest }: { children: React.ReactNode; to: string; search?: { section?: string } }) => (
    <a href={search?.section ? `${to}?section=${search.section}` : to} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/airdrops", () => ({
  getPendingAirdrops: vi.fn(async () => [
    { sender_id: "0.0.100", receiver_id: "0.0.200", token_id: "0.0.456858", amount: 1_000_000, serial_number: null },
  ]),
  getTokenInfo: vi.fn(async () => ({
    token_id: "0.0.456858",
    name: "USD Coin",
    symbol: "USDC",
    decimals: "6",
    type: "FUNGIBLE_COMMON",
    treasury_account_id: "0.0.100",
    pause_key: null,
    kyc_key: null,
    freeze_key: null,
  })),
  tokenAmount: (units: number, decimals: string | number) => units / 10 ** Number(decimals),
}));

describe("Onboarding tips state", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("shows all first-time tips by default and dismisses individually", () => {
    expect(isTipVisible("send")).toBe(true);
    expect(isTipVisible("stake")).toBe(true);
    expect(isTipVisible("schedule")).toBe(true);

    dismissTip("send");
    expect(isTipVisible("send")).toBe(false);
    expect(isTipVisible("stake")).toBe(true);
    expect(readOnboarding().dismissed).toEqual(["send"]);
  });

  it("hides every tip when skipping all", () => {
    skipAllTips();
    expect(isTipVisible("send")).toBe(false);
    expect(isTipVisible("stake")).toBe(false);
    expect(isTipVisible("schedule")).toBe(false);
    expect(localStorage.getItem(ONBOARDING_KEY)).toContain("skippedAll");
  });
});

describe("FirstTimeTip interactive guide", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("steps through the first-send guide and dismisses on Got it", () => {
    render(<FirstTimeTip tip="send" />);
    expect(screen.getByText("Enter who you're paying")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Next/i }));
    expect(screen.getByText("Review and approve")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Got it/i }));
    expect(screen.queryByText("Review and approve")).not.toBeInTheDocument();
    expect(isTipVisible("send")).toBe(false);
  });

  it("allows skipping all tutorials immediately", () => {
    render(<FirstTimeTip tip="schedule" />);
    fireEvent.click(screen.getByRole("button", { name: "Skip all tips" }));
    expect(isTipVisible("send")).toBe(false);
    expect(isTipVisible("stake")).toBe(false);
    expect(isTipVisible("schedule")).toBe(false);
  });
});

describe("IncomingTokens plain-language prompt and empty-balance routing", () => {
  it("shows plain-language allow prompt with fee preview and Buy HBAR route when balance is 0", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <IncomingTokens accountId="0.0.200" tinybar={0} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Allow this token in your wallet")).toBeInTheDocument();
    expect(screen.getByText(/Estimated network fee/i)).toBeInTheDocument();
    expect(screen.getByText(/~0\.05 ℏ/)).toBeInTheDocument();
    const buyLink = screen.getByRole("link", { name: /Buy HBAR/i });
    expect(buyLink).toHaveAttribute("href", "/vault?section=buy");
  });
});
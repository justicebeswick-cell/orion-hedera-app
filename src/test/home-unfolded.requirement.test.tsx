import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const real = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...real,
    Link: ({ children, to, ...props }: { children?: React.ReactNode; to: string }) => <a href={typeof to === "string" ? to : "/"} {...props}>{children}</a>,
  };
});
vi.mock("@/lib/hedera", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/hedera")>();
  return {
    ...real,
    getAccount: async () => ({ tinybar: 10_000_000_000, account: "0.0.123", staked_node_id: 49, pending_reward: 0 }),
    getTransactions: async () => [],
    getLag: async () => ({ lagMs: 0, healthy: true }),
    hbarUsdLive: async () => 0.05,
  };
});
vi.mock("@/lib/portfolio", () => ({ heldTokens: async () => [], totalInHbar: (value: number) => value }));
vi.mock("@/lib/signer", () => ({ signMode: () => ({ kind: "local" }) }));
vi.mock("@/lib/use-portfolio-history", () => {
  const now = Date.now();
  const points = [
    { at: now - 50 * 60_000, value: 4.6 },
    { at: now - 20 * 60_000, value: 4.8 },
    { at: now - 5 * 60_000, value: 4.5 },
  ];
  return {
    usePortfolioHistory: () => points,
    usePortfolioHistoryDetails: () => ({ points, hasChainHistory: true, isLoading: false }),
    savePortfolioObservation: () => points,
  };
});

import { Route } from "@/routes/index";

const Home = Route.options.component as unknown as () => React.ReactElement;

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(async () => {
  await vi.dynamicImportSettled();
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function openHome(unfolded: boolean) {
  localStorage.setItem("aurion.account", "0.0.123");
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: unfolded && query.includes("min-width: 700px") && query.includes("orientation: landscape"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
    onchange: null,
  }));
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ tokens: [], nfts: [], transactions: [], blocks: [] }), { status: 200, headers: { "content-type": "application/json" } }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Home /></QueryClientProvider>);
  return client;
}

describe("Unfolded Home reveals the compact chart", () => {
  it("keeps the phone Home chart-free", async () => {
    const client = openHome(false);
    expect(await screen.findByRole("link", { name: "Portfolio holdings" })).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Portfolio value/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Tokens/ })).toBeInTheDocument();
    client.clear();
  });
  it("shows the compact chart, centered Tokens and NFTs controls, and switches the right column to NFTs", async () => {
    const client = openHome(true);
    expect(await screen.findByRole("img", { name: /Portfolio value/ })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Home chart timeframe" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tokens/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open performance chart" })).toHaveAttribute("href", "/performance");
    fireEvent.click(screen.getByRole("button", { name: /NFTs/ }));
    expect(await screen.findByText("No collectibles yet.")).toBeInTheDocument();
    client.clear();
  });
});

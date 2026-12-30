import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const real = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...real,
    Link: ({ children, to, ...props }: { children?: React.ReactNode; to: string }) => <a href={to} {...props}>{children}</a>,
  };
});
vi.mock("@/lib/hedera", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/hedera")>();
  return {
    ...real,
    getAccount: async () => ({ tinybar: 10_000_000_000, account: "0.0.123", staked_node_id: null, pending_reward: 0 }),
    getTransactions: async () => [],
    getLag: async () => ({ lagMs: 0, healthy: true }),
    hbarUsdLive: async () => 0.05,
  };
});
vi.mock("@/lib/portfolio", () => ({ heldTokens: async () => [], totalInHbar: (value: number) => value }));
vi.mock("@/lib/signer", () => ({ signMode: () => ({ kind: "local" }) }));

import { GeneralSettings } from "@/components/general-settings";
import { Route } from "@/routes/index";

const Home = Route.options.component as unknown as () => React.ReactElement;

afterEach(async () => {
  await vi.dynamicImportSettled();
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function openHome() {
  localStorage.setItem("aurion.account", "0.0.123");
  localStorage.setItem("aurion.general", JSON.stringify({ showWorth: false, showChart: false, showPrices: false, showReserve: false }));
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ tokens: [], transactions: [], blocks: [] }), { status: 200, headers: { "content-type": "application/json" } }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Home /></QueryClientProvider>);
  return client;
}

describe("Home screen features stay enabled without General settings switches", () => {
  it("A wallet owner sees the portfolio balance despite a previously disabled choice", async () => {
    const client = openHome();
    expect(await screen.findByRole("link", { name: "Portfolio holdings" })).toBeInTheDocument();
    client.clear();
  });
  it("A wallet owner can hide the portfolio chart from a saved choice", async () => {
    const client = openHome();
    expect(await screen.findByRole("link", { name: "Portfolio holdings" })).toBeInTheDocument();
    expect(screen.queryByText("Total balance")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Portfolio timeframe" })).not.toBeInTheDocument();
    expect(screen.getByText(/Past 1 HR/)).toBeInTheDocument();
    client.clear();
  });
  it("A wallet owner sees the HBAR price despite a previously disabled choice", async () => {
    const client = openHome();
    expect(await screen.findByText(/per HBAR/)).toBeInTheDocument();
    client.clear();
  });
  it("A wallet owner no longer sees the removed HBAR reserve row on Home", async () => {
    const client = openHome();
    await screen.findByRole("link", { name: "Portfolio holdings" });
    expect(screen.queryByText("Required HBAR reserve")).not.toBeInTheDocument();
    client.clear();
  });
  it("A wallet owner opens General with a portfolio chart switch and without the other Home Screen switches", () => {
    render(<GeneralSettings />);
    expect(screen.getByText("Home Screen")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Show portfolio chart" })).toBeChecked();
    for (const name of ['“Portfolio balance” on home screen', "Show asset prices on home screen", "Show reserve value on home screen"]) {
      expect(screen.queryByRole("switch", { name })).not.toBeInTheDocument();
    }
    expect(screen.getByRole("switch", { name: "Hide decimals" })).toBeInTheDocument();
  });
});

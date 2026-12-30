import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getPreferences } from "@/lib/preferences";
import { getSecurityPreferences } from "@/lib/security-preferences";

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
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ tokens: [], transactions: [], blocks: [] }), { status: 200, headers: { "content-type": "application/json" } }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Home /></QueryClientProvider>);
  return client;
}

describe("Home always uses the chart-free layout", () => {
  it("opens Home without the portfolio chart or range tabs", async () => {
    const client = openHome();
    expect(await screen.findByRole("link", { name: "Portfolio holdings" })).toBeInTheDocument();
    expect(screen.queryByText("Total balance")).not.toBeInTheDocument();
    expect(document.querySelector(".home-balance-hbar")).toBeNull();
    expect(screen.queryByRole("group", { name: "Portfolio timeframe" })).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Portfolio value/ })).not.toBeInTheDocument();
    expect(screen.getByText("USD")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Portfolio performance" })).toHaveAttribute("href", "/performance");
    expect(screen.getByText(/Past 1 HR/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Send/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Swap/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Receive/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Buy$/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Buy HBAR/ })).not.toBeInTheDocument();
    client.clear();
  });
  it("lets the eye hide and show the balance", async () => {
    const client = openHome();
    fireEvent.click(await screen.findByRole("button", { name: "Hide balance" }));
    expect(getSecurityPreferences().hideBalance).toBe(true);
    expect(screen.getByRole("button", { name: "Show balance" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show balance" }));
    expect(getSecurityPreferences().hideBalance).toBe(false);
    client.clear();
  });
  it("ignores an older stored chart choice and keeps General free of the chart switch", () => {
    localStorage.setItem("aurion.general", JSON.stringify({ showChart: true }));
    expect(getPreferences()).not.toHaveProperty("showChart");
    render(<GeneralSettings />);
    expect(screen.queryByRole("switch", { name: "Show portfolio chart" })).not.toBeInTheDocument();
  });
});

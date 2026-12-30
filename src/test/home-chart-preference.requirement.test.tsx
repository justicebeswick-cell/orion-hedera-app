import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getPreferences, savePreferences } from "@/lib/preferences";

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

describe("The portfolio chart preference controls the Home layout", () => {
  it("opens Home with the chart on by default", async () => {
    const client = openHome();
    expect(await screen.findByRole("group", { name: "Portfolio timeframe" })).toBeInTheDocument();
    expect(screen.getByText("Total balance")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Buy HBAR/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Send/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Buy$/ })).not.toBeInTheDocument();
    client.clear();
  });
  it("hides the chart and range tabs after the saved choice is off", async () => {
    savePreferences({ showChart: false });
    const client = openHome();
    expect(await screen.findByRole("link", { name: "Portfolio holdings" })).toBeInTheDocument();
    expect(screen.queryByText("Total balance")).not.toBeInTheDocument();
    expect(document.querySelector(".home-balance-hbar")).toBeNull();
    expect(screen.queryByRole("group", { name: "Portfolio timeframe" })).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Portfolio value/ })).not.toBeInTheDocument();
    expect(screen.getByText("USD")).toBeInTheDocument();
    expect(screen.getByText(/Past 1 HR/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Send/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Swap/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Receive/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Buy$/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Buy HBAR/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Scan/ })).not.toBeInTheDocument();
    client.clear();
  });
  it("keeps the hidden chart choice after a reload", () => {
    savePreferences({ showChart: false });
    expect(getPreferences().showChart).toBe(false);
    expect(JSON.parse(localStorage.getItem("aurion.general") ?? "{}")).toMatchObject({ showChart: false });
  });
  it("lets General turn the portfolio chart off and back on", () => {
    render(<GeneralSettings />);
    const toggle = screen.getByRole("switch", { name: "Show portfolio chart" });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    expect(getPreferences().showChart).toBe(false);
    fireEvent.click(toggle);
    expect(getPreferences().showChart).toBe(true);
  });
});

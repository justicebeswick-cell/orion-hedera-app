import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const real = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...real,
    Link: ({ children, to }: { children?: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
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

import { Route } from "@/routes/index";

const Home = Route.options.component as unknown as () => React.ReactElement;

afterEach(async () => {
  await vi.dynamicImportSettled();
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function pressedRange(name: string): boolean {
  return screen.getByRole("button", { name }).getAttribute("aria-pressed") === "true";
}

describe("The portfolio chart opens on the 1 hour timeframe", () => {
  it("Opening the app shows the chart set to 1 HR rather than a longer timeframe", async () => {
    localStorage.setItem("aurion.account", "0.0.123");
    vi.stubGlobal(
      "fetch",
      async () => new Response(JSON.stringify({ tokens: [], transactions: [], blocks: [] }), { status: 200, headers: { "content-type": "application/json" } }),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Home />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByRole("group", { name: "Portfolio timeframe" })).toBeInTheDocument());

    expect(pressedRange("1 HR")).toBe(true);
    expect(pressedRange("1D")).toBe(false);
    expect(pressedRange("1M")).toBe(false);
    client.clear();
  });
});

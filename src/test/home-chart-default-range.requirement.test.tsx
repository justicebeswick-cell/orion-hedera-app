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

import { Route } from "@/routes/index";

const Home = Route.options.component as unknown as () => React.ReactElement;

afterEach(async () => {
  await vi.dynamicImportSettled();
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("Home keeps the 1 hour performance window without showing the chart", () => {
  it("Opening the app shows Past 1 HR and does not render the portfolio chart", async () => {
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

    await waitFor(() => expect(screen.getByRole("link", { name: "Portfolio performance" })).toHaveAttribute("href", "/performance"));
    expect(screen.getByText(/Past 1 HR/)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Portfolio timeframe" })).not.toBeInTheDocument();
    client.clear();
  });
});

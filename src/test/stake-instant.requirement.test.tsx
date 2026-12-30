import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const real = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...real,
    Link: ({ children, to }: { children?: React.ReactNode; to: string }) => (
      <a href={to}>{children}</a>
    ),
  };
});

import { Route } from "@/routes/stake";

const Stake = Route.options.component as unknown as () => React.ReactElement;

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Stake first paint", () => {
  it("shows the Home account node, balance, and rewards immediately from cache", () => {
    localStorage.setItem("aurion.account", "0.0.11002161");
    localStorage.setItem(
      "orion.lastAcct.0.0.11002161",
      JSON.stringify({
        id: "0.0.11002161",
        tinybar: 10_099_510_540,
        asOf: "1.0",
        stakedNode: 49,
        pendingReward: 0,
      }),
    );
    localStorage.setItem(
      "orion.lastStake.0.0.11002161",
      JSON.stringify({
        stakedNodeId: 49,
        stakedAccountId: null,
        declineReward: false,
        pendingReward: 0,
        stakePeriodStart: "1798502400.000000000",
        balance: 10_099_510_540,
      }),
    );
    localStorage.setItem("orion.lastRewards.0.0.11002161", JSON.stringify([]));
    localStorage.setItem(
      "orion.lastNodes",
      JSON.stringify([
        {
          node_id: 49,
          description: "Hosted by Apex | Athens",
          stake: 1,
          stake_rewarded: 1,
          max_stake: 100,
          reward_rate_start: 493150,
        },
      ]),
    );
    vi.spyOn(Route, "useSearch").mockReturnValue({});
    vi.spyOn(Route, "useNavigate").mockReturnValue(vi.fn() as never);
    vi.stubGlobal("fetch", () => new Promise(() => {}));

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Stake />
      </QueryClientProvider>,
    );

    expect(screen.getByText(/Staking to/)).toBeInTheDocument();
    expect(screen.getByText(/Node 49/)).toBeInTheDocument();
    expect(screen.queryByText("Reading balance…")).not.toBeInTheDocument();
    expect(screen.getByText(/in your account/)).toBeInTheDocument();
    expect(screen.getByText("Pending reward")).toBeInTheDocument();
    expect(screen.queryByText("—")).not.toBeInTheDocument();
    client.clear();
  });
});

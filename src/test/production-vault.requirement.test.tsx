import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
vi.mock("@tanstack/react-router", async (original) => ({ ...await original<typeof import("@tanstack/react-router")>(), useNavigate: () => vi.fn(), Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a> }));
import { Route } from "@/routes/vault";
beforeEach(() => {
  localStorage.setItem("aurion.account", "0.0.123");
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ account: "0.0.123", balance: { balance: 100000000 }, max_automatic_token_associations: 0, days: [], nfts: [], links: { next: null }, holdings: null, name: "Synthetic ETF", price: 1, tokens: [], transactions: [], airdrops: [], rates: [], at: 1, pools: [] }), { headers: { "Content-Type": "application/json" } }));
  vi.spyOn(Route, "useSearch").mockReturnValue({ section: undefined, scan: undefined, to: undefined, amount: undefined, memo: undefined, uri: undefined });
});
afterEach(async () => { await vi.dynamicImportSettled(); cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });
describe("The unfinished Cross Chain planner is hidden unless explicitly enabled", () => {
  it("A wallet owner sees working Vault sections without an unfinished Cross Chain tab", async () => {
    const Page = Route.options.component;
    if (typeof Page !== "function") throw new Error("Missing Vault page");
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
    expect(await screen.findByRole("tab", { name: "Swap" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Cross Chain" })).not.toBeInTheDocument();
    expect(screen.queryByTitle("CLPRRouter public testnet planner")).not.toBeInTheDocument();
    client.clear();
  });
});

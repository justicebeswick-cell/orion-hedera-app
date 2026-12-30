import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", async (original) => ({
  ...await original<typeof import("@tanstack/react-router")>(),
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

// Signing is not what these tests check: a completed send is faked at the signer boundary.
vi.mock("@/lib/signer", async (original) => {
  const real = await original<typeof import("@/lib/signer")>();
  return { ...real, signMode: () => ({ kind: "device" }), sendHbar: vi.fn(async () => "0.0.1@1") };
});

import { audit, checkSend, readSendLedger, recordSend } from "@/lib/guard";

const alias = "0x1234567890abcdef1234567890abcdef12345678";
const account = "0.0.123";
const recipient = "0.0.456";

/** Every send below passes the recipient screen; only the daily cap is under test. */
function reachableRecipient() {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ account: recipient }), { status: 200 })));
}

beforeEach(() => {
  localStorage.clear();
  reachableRecipient();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("Completed sends keep counting toward the daily limit even after the activity log is cleared", () => {
  it("A wallet owner who clears the activity log is still stopped once completed sends reach the daily cap", async () => {
    recordSend({ from: account, amount: 5000, txId: "0.0.1@1" });
    localStorage.removeItem("aurion.audit");

    expect(await checkSend(account, alias, 1, { allowNewAccount: true })).toContain("Daily limit");
  });

  it("A send completed before the ledger existed still counts after the activity log is cleared", async () => {
    audit({ action: "send", detail: `${account} → ${recipient} 5000 ℏ`, ok: true, txId: "0.0.1@1" });
    expect(readSendLedger()).toHaveLength(1);
    localStorage.removeItem("aurion.audit");

    expect(await checkSend(account, alias, 1, { allowNewAccount: true })).toContain("Daily limit");
  });

  it("A send that failed does not count toward the daily limit", async () => {
    audit({ action: "send", detail: `${account} → ${recipient} 5000 ℏ · rejected`, ok: false });

    expect(await checkSend(account, alias, 1, { allowNewAccount: true })).toBeNull();
  });

  it("A send from more than a day ago no longer counts toward the daily limit", async () => {
    localStorage.setItem(
      "aurion.sendLedger",
      JSON.stringify([{ at: new Date(Date.now() - 25 * 3_600_000).toISOString(), from: account, amount: 5000 }]),
    );

    expect(await checkSend(account, alias, 1, { allowNewAccount: true })).toBeNull();
  });

  it("Sends from a different wallet do not use up this wallet's daily limit", async () => {
    recordSend({ from: "0.0.999", amount: 5000 });

    expect(await checkSend(account, alias, 1, { allowNewAccount: true })).toBeNull();
  });

  it("Clearing the activity log in Settings leaves the completed sends that enforce the daily limit", async () => {
    recordSend({ from: account, amount: 5000, txId: "0.0.1@1" });
    audit({ action: "send", detail: `${account} → ${recipient} 5000 ℏ`, ok: true, txId: "0.0.1@1" });
    vi.stubGlobal("confirm", () => true);

    const { Route } = await import("@/routes/settings");
    const Page = Route.options.component;
    if (typeof Page !== "function") throw new Error("Missing Settings page");
    render(<QueryClientProvider client={new QueryClient()}><Page /></QueryClientProvider>);

    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear activity log" }));

    expect(localStorage.getItem("aurion.audit")).toBeNull();
    expect(readSendLedger()).toHaveLength(1);
    expect(await checkSend(account, alias, 1, { allowNewAccount: true })).toContain("Daily limit");
  });

  it("A send completed in Vault still counts toward the daily limit after the activity log is cleared", async () => {
    localStorage.setItem("aurion.account", account);
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
      const target = String(url);
      if (target.includes(`/accounts/${recipient}`)) return new Response(JSON.stringify({ account: recipient }), { status: 200 });
      return new Response(JSON.stringify({ account, balance: { balance: 10_000_000_000 }, max_automatic_token_associations: 0, days: [], nfts: [], links: { next: null }, holdings: null, name: "Synthetic ETF", price: 1, tokens: [], transactions: [], airdrops: [], rates: [], at: 1, pools: [] }), { headers: { "Content-Type": "application/json" } });
    }));

    const { Route } = await import("@/routes/vault");
    vi.spyOn(Route, "useSearch").mockReturnValue({ section: "send", scan: undefined, to: undefined, amount: undefined, memo: undefined, uri: undefined });
    const Page = Route.options.component;
    if (typeof Page !== "function") throw new Error("Missing Vault page");
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);

    fireEvent.change(screen.getByLabelText("Send amount in HBAR"), { target: { value: "5" } });
    fireEvent.change(screen.getByPlaceholderText("To 0.0.… or 0x…"), { target: { value: recipient } });
    fireEvent.click(await screen.findByRole("button", { name: "Send 5 ℏ" }));

    const dialog = await screen.findByRole("dialog", { name: "What you're approving" });
    within(dialog).getAllByRole("checkbox").forEach((box) => fireEvent.click(box));
    fireEvent.change(within(dialog).getByLabelText("Device passphrase"), { target: { value: "correct horse" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send 5 ℏ" }));

    expect(await screen.findByText("Sent on Hedera")).toBeInTheDocument();
    expect(readSendLedger().map((r) => ({ from: r.from, amount: r.amount, txId: r.txId }))).toEqual([{ from: account, amount: 5, txId: "0.0.1@1" }]);

    localStorage.removeItem("aurion.audit");
    expect(readSendLedger()).toHaveLength(1);

    client.clear();
  });
});

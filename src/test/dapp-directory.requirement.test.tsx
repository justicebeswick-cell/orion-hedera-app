import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const wallet = vi.hoisted(() => ({ saved: [] as { name: string; url: string }[], saveBookmarks: vi.fn(), startWallet: vi.fn(async () => ({})), state: { ready: true, error: "", pending: [], sessions: [] } }));
vi.mock("@/lib/dapp-wallet", () => ({ pair: vi.fn(), startWallet: wallet.startWallet, subscribe: () => () => {}, snapshot: () => wallet.state, readBookmarks: () => wallet.saved, saveBookmarks: wallet.saveBookmarks, disconnect: vi.fn() }));
vi.mock("@/components/aurion", () => ({ Label: ({ children }: { children: React.ReactNode }) => <p>{children}</p> }));
vi.mock("@/components/qr-scanner", () => ({ QrScanner: () => null }));
import { DappBrowser } from "@/components/dapp-browser";
import { DAPPS } from "@/lib/dapp-directory";

const opened = vi.fn();
async function open() { render(<DappBrowser />); await waitFor(() => expect(wallet.startWallet).toHaveBeenCalled()); }
beforeEach(() => { vi.clearAllMocks(); wallet.saved = []; localStorage.clear(); vi.stubGlobal("open", opened); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Hedera apps can be browsed, saved and opened from Discover", () => {
  it("An owner opening Discover sees apps grouped by kind, each with its logo", async () => {
    await open();
    expect(screen.getByRole("heading", { name: "Exchanges" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "NFT markets" })).toBeInTheDocument();
    const card = screen.getByRole("button", { name: "Open SaucerSwap" });
    expect(card.querySelector("img")).toHaveAttribute("src", expect.stringContaining("saucerswap"));
  });
  it("An owner tapping an app opens it in a new tab and finds it under Recent", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Open Bonzo Finance" }));
    expect(opened).toHaveBeenCalledWith("https://app.bonzo.finance", "_blank", "noopener,noreferrer");
    const recent = screen.getByRole("heading", { name: "Recent" }).closest("section");
    expect(within(recent as HTMLElement).getByRole("button", { name: "Open Bonzo Finance" })).toBeInTheDocument();
  });
  it("An owner tapping an app's heart keeps it under Favorites, and tapping again removes it", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Add SentX to favorites" }));
    expect(wallet.saveBookmarks).toHaveBeenLastCalledWith([{ name: "SentX", url: "https://sentx.io" }]);
    const favorites = screen.getByRole("heading", { name: "Favorites" }).closest("section") as HTMLElement;
    expect(within(favorites).getByRole("button", { name: "Open SentX" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove SentX from favorites" }));
    expect(wallet.saveBookmarks).toHaveBeenLastCalledWith([]);
  });
  it("An owner choosing a category or typing a name sees only matching apps", async () => {
    await open();
    fireEvent.click(screen.getByRole("tab", { name: "Lending" }));
    expect(screen.getByRole("button", { name: "Open Bonzo Finance" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open SaucerSwap" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "All" }));
    fireEvent.change(screen.getByLabelText("Search apps or enter an address"), { target: { value: "sauce" } });
    expect(screen.getByRole("button", { name: "Open SaucerSwap" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Bonzo Finance" })).not.toBeInTheDocument();
  });
  it("An owner typing an address can open an app that isn't listed", async () => {
    await open();
    fireEvent.change(screen.getByLabelText("Search apps or enter an address"), { target: { value: "example.org" } });
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(opened).toHaveBeenCalledWith("https://example.org", "_blank", "noopener,noreferrer");
  });
  it("Every listed app opens a secure address and none belongs to the closed Kabila marketplace", () => {
    for (const app of DAPPS) { expect(app.url).toMatch(/^https:\/\//); expect(app.url).not.toMatch(/kabila/i); expect(app.logo).toMatch(/^\/__l5e\/assets-v1\//); }
  });
});

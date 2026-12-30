import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const wallet = vi.hoisted(() => ({ pair: vi.fn(async (_uri: string) => {}), startWallet: vi.fn(async () => ({})), state: { ready: true, error: "", pending: [], sessions: [] } }));
vi.mock("@/lib/dapp-wallet", () => ({ pair: wallet.pair, startWallet: wallet.startWallet, subscribe: () => () => {}, snapshot: () => wallet.state, readBookmarks: () => [], saveBookmarks: vi.fn(), disconnect: vi.fn() }));
vi.mock("@/components/aurion", () => ({ Label: ({ children }: { children: React.ReactNode }) => <p>{children}</p> }));
vi.mock("@/components/qr-scanner", () => ({ QrScanner: () => null }));
import { DappBrowser } from "@/components/dapp-browser";

const CODE = "wc:0a1b2c3d@2?relay-protocol=irn&symKey=abcdef0123456789";
const clipboard = (text: string | Error) => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { readText: () => (text instanceof Error ? Promise.reject(text) : Promise.resolve(text)) } });
async function open() { render(<DappBrowser />); await waitFor(() => expect(wallet.startWallet).toHaveBeenCalled()); }

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); });

describe("A copied connection code connects an app in one step", () => {
  it("An owner tapping Paste & connect with a copied code is connected without typing", async () => {
    clipboard(CODE);
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Paste & connect" }));
    await waitFor(() => expect(wallet.pair).toHaveBeenCalledWith(CODE));
    expect(await screen.findByRole("status")).toHaveTextContent("Connected to the app");
  });
  it("An owner pasting a code into the box is connected without pressing Connect", async () => {
    await open();
    fireEvent.paste(screen.getByLabelText("WalletConnect link"), { clipboardData: { getData: () => `  ${CODE}\n` } });
    await waitFor(() => expect(wallet.pair).toHaveBeenCalledWith(CODE));
  });
  it("An owner whose code arrives wrapped in a link is still connected", async () => {
    clipboard(`https://orion-hedera.app/wc?uri=${encodeURIComponent(CODE)}`);
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Paste & connect" }));
    await waitFor(() => expect(wallet.pair).toHaveBeenCalledWith(CODE));
  });
  it("An owner who copied something else is told what to copy and nothing is connected", async () => {
    clipboard("0.0.1001");
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Paste & connect" }));
    expect(await screen.findByRole("status")).toHaveTextContent("isn't a connection code");
    expect(wallet.pair).not.toHaveBeenCalled();
  });
  it("An owner whose phone blocks clipboard access is pointed to the paste box", async () => {
    clipboard(new Error("denied"));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Paste & connect" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Paste the code into the box");
  });
});

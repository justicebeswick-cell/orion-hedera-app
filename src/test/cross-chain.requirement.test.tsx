import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

vi.mock("@/components/aurion", () => ({
  Shell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  Panel: ({ children }: { children: ReactNode }) => <section>{children}</section>,
}));
import { CrossChain } from "@/components/cross-chain";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Cross Chain offers a separate CLPR testnet workspace", () => {
  it("A user opens the testnet workspace and can explore the external CLPRouter demo", () => {
    render(<CrossChain />);
    fireEvent.click(screen.getByRole("button", { name: "Open testnet workspace" }));
    expect(screen.getByText("Testnet workspace open · read-only · no wallet connected")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open external CLPRouter demo" })).toHaveAttribute("href", "https://clprouter-demo.doyoka-platform.workers.dev/");
    expect(screen.getByRole("link", { name: "Open external CLPRouter demo" })).toHaveAttribute("rel", "noopener noreferrer");
  });
  it("A user checks the documented deployment and sees only testnet observations", async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes("/blocks?") ? { blocks: [{ number: 123, timestamp: { to: "1797093384.420076104" } }] } : { contract_id: "0.0.10806974", deleted: false }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CrossChain />);
    fireEvent.click(screen.getByRole("button", { name: "Open testnet workspace" }));
    fireEvent.click(screen.getByRole("button", { name: "Check testnet deployment" }));
    expect(await screen.findByText("Testnet mirror responded · documented router found")).toBeInTheDocument();
    expect(screen.getByText(/Latest returned block: 123/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [url] of fetchMock.mock.calls) expect(url).toMatch(/^https:\/\/testnet\.mirrornode\.hedera\.com\/api\/v1\//);
  });
  it("A user sees an unavailable result rather than a successful check when testnet fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    render(<CrossChain />);
    fireEvent.click(screen.getByRole("button", { name: "Open testnet workspace" }));
    fireEvent.click(screen.getByRole("button", { name: "Check testnet deployment" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Testnet checks are unavailable. No funds moved.");
    expect(screen.queryByText("Testnet mirror responded · documented router found")).not.toBeInTheDocument();
  });
  it("A user inspects a testnet wallet without connecting the real wallet", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url.includes("/accounts/") ? { account: "0.0.1234", balance: { balance: 150000000 } } : { transactions: [] }), { status: 200 })));
    render(<CrossChain view="wallet" />);
    fireEvent.change(screen.getByLabelText("Testnet account ID"), { target: { value: "0.0.1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Read testnet wallet" }));
    expect(await screen.findByText("1.5")).toBeInTheDocument();
    expect(screen.getByText("No recent testnet transactions.")).toBeInTheDocument();
  });
  it("A user sees that a successful testnet receipt does not prove cross-chain settlement", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ transactions: [{ result: "SUCCESS", name: "CONTRACTCALL", consensus_timestamp: "1790851318.972556105" }] }))));
    render(<CrossChain view="receipts" />);
    fireEvent.change(screen.getByLabelText("Testnet consensus timestamp"), { target: { value: "1790851318.972556105" } });
    fireEvent.click(screen.getByRole("button", { name: "Look up testnet receipt" }));
    expect(await screen.findByText("Transaction result: SUCCESS")).toBeInTheDocument();
    expect(screen.getByText("Cross-chain settlement: not verified")).toBeInTheDocument();
  });
  it("A user can explore the reverse route and sees the documented proof limitation", () => {
    render(<CrossChain />);
    fireEvent.click(screen.getByRole("button", { name: "Reverse route" }));
    expect(screen.getByText("Return proof unavailable in documented deployment · not executable")).toBeInTheDocument();
  });
  it("A user completes a practice flow without a network call or an invented receipt", () => {
    const network = vi.fn(); vi.stubGlobal("fetch", network);
    render(<CrossChain view="practice" />);
    fireEvent.change(screen.getByLabelText("Practice recipient (Hedera testnet)"), { target: { value: "0.0.1234" } });
    fireEvent.change(screen.getByLabelText("Practice amount (test units, not a conversion)"), { target: { value: "1.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Review practice flow" }));
    fireEvent.click(screen.getByRole("button", { name: "Complete simulation" }));
    expect(screen.getByText("Simulation complete. No funds moved and no on-chain receipt was created.")).toBeInTheDocument();
    expect(network).not.toHaveBeenCalled();
  });
  it("A user cannot review a practice transfer with an invalid recipient or amount", () => {
    render(<CrossChain view="practice" />);
    fireEvent.click(screen.getByRole("button", { name: "Review practice flow" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid testnet recipient and a positive practice amount.");
    expect(screen.queryByRole("button", { name: "Complete simulation" })).not.toBeInTheDocument();
  });
});

describe("Cross Chain testing leaves the live wallet unchanged", () => {
  it("A user exploring testnet cannot enable mainnet transfers or change the saved wallet", () => {
    localStorage.setItem("aurion.account", "0.0.123");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<CrossChain />);
    fireEvent.click(screen.getByRole("button", { name: "Open testnet workspace" }));
    expect(screen.getByRole("button", { name: "Mainnet cross-chain transfers unavailable" })).toBeDisabled();
    expect(screen.getByText(/does not connect your wallet, request signatures, access keys or move funds/)).toBeInTheDocument();
    expect(localStorage.getItem("aurion.account")).toBe("0.0.123");
    expect(fetchMock).not.toHaveBeenCalled();
    localStorage.removeItem("aurion.account");
  });
});
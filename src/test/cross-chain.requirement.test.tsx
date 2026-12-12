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
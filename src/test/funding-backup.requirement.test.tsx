import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("@/lib/keystore", () => ({ readKeystoreMeta: () => ({ publicKey: "synthetic-public", accountId: "0.0.1001" }) }));
import { FundingBackupGate } from "@/components/funding-backup-gate";
import { ReceivePanel } from "@/components/receive-panel";
vi.mock("@/components/nft-receive", () => ({ NftReceive: () => null }));
vi.mock("@/lib/hedera", () => ({ hbarUsdLive: async () => 0.05 }));
import { markPhraseVerified } from "@/lib/recovery";
afterEach(() => { cleanup(); localStorage.clear(); });
describe("A new device wallet must verify its backup before showing its creation funding address", () => {
  it("An owner without a checked backup sees recovery instead of an address or QR code", () => {
    render(<FundingBackupGate accountId="0.0.1001"><p>0.0.1001</p><svg aria-label="Funding QR" /></FundingBackupGate>);
    expect(screen.getByRole("alert")).toHaveTextContent("Verify your backup"); expect(screen.queryByText("0.0.1001")).not.toBeInTheDocument(); expect(screen.queryByLabelText("Funding QR")).not.toBeInTheDocument();
  });
  it("An owner with verified recovery words can see a new wallet’s funding address", async () => {
    markPhraseVerified("synthetic-public");
    render(<FundingBackupGate publicKey="synthetic-public"><p>Synthetic funding address</p></FundingBackupGate>);
    expect(await screen.findByText("Synthetic funding address")).toBeInTheDocument();
  });
});

describe("Receive shows the wallet address and QR code without requiring a verified backup", () => {
  it("An owner without a checked backup sees the Receive address and QR code", () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ReceivePanel accountId="0.0.1001" /></QueryClientProvider>);
    expect(screen.getByText("0.0.1001")).toBeInTheDocument();
    expect(screen.getByTitle("Receive QR code")).toBeInTheDocument();
    expect(screen.queryByText("Verify your backup before receiving funds")).not.toBeInTheDocument();
  });
});

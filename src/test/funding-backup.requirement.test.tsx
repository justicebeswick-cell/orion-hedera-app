import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("@/lib/keystore", () => ({ readKeystoreMeta: () => ({ publicKey: "synthetic-public", accountId: "0.0.1001" }) }));
import { FundingBackupGate } from "@/components/funding-backup-gate";
import { markPhraseVerified } from "@/lib/recovery";
afterEach(() => { cleanup(); localStorage.clear(); });
describe("A device wallet must verify its backup before showing a funding address", () => {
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

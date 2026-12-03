import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  addressEdges,
  assessTokenSafety,
  hideToken,
  readHiddenTokens,
  unhideToken,
} from "@/lib/safety";
import { saveContact } from "@/lib/contacts";
import {
  getSecurityPreferences,
  saveSecurityPreferences,
  SECURITY_DEFAULTS,
} from "@/lib/security-preferences";
import { ApprovalModal } from "@/components/approval-preview";
import { SecurityOptions } from "@/components/security-options";

vi.mock("@/lib/hedera", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/hedera")>();
  return { ...actual, hbarUsdLive: vi.fn().mockResolvedValue(0.25) };
});

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("Phase 7: Safety UX", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("extracts start and end characters for Hedera and EVM addresses", () => {
    expect(addressEdges("0.0.1234567")).toEqual({
      start: "0.0.12",
      end: "567",
      compact: "0.0.12…567",
    });
    expect(addressEdges("0x1a2b3c4d5e6f789012345678901234567890abcd")).toEqual({
      start: "0x1a2b",
      end: "abcd",
      compact: "0x1a2b…abcd",
    });
  });

  it("flags phishing/impersonator tokens as suspicious, unverified as unknown, and verified as safe", () => {
    expect(assessTokenSafety({ id: "0.0.456858", symbol: "USDC", name: "USD Coin", verified: true }).level).toBe("verified");
    expect(assessTokenSafety({ id: "0.0.999999", symbol: "USDC", name: "Fake USD Coin", verified: false }).level).toBe("suspicious");
    expect(assessTokenSafety({ id: "0.0.999998", symbol: "GIFT", name: "Visit claim-hbar.xyz to claim free", verified: false }).level).toBe("suspicious");
    expect(assessTokenSafety({ id: "0.0.888888", symbol: "FOO", name: "Community Token", verified: false }).level).toBe("unknown");
  });

  it("hides and unhides spam tokens locally", () => {
    expect(readHiddenTokens()).toEqual([]);
    hideToken("0.0.999998");
    expect(readHiddenTokens()).toEqual(["0.0.999998"]);
    unhideToken("0.0.999998");
    expect(readHiddenTokens()).toEqual([]);
  });

  it("persists spending confirmation threshold and new-address warning settings", () => {
    expect(getSecurityPreferences()).toEqual(SECURITY_DEFAULTS);
    saveSecurityPreferences({ confirmAboveHbar: 250, warnNewAddress: false, autoLock: 30 });
    expect(getSecurityPreferences()).toMatchObject({
      confirmAboveHbar: 250,
      warnNewAddress: false,
      autoLock: 30,
    });
  });

  it("requires new-address edge check and large-spend confirmation in the approval modal", async () => {
    const onApprove = vi.fn();
    wrap(
      <ApprovalModal
        open
        accountId="0.0.100001"
        summary={{
          action: "Send HBAR",
          amount: "250 ℏ",
          amountHbar: 250,
          recipient: "0.0.9876543",
          feeHbar: 0.0001,
        }}
        mode={{ kind: "device" }}
        bio={false}
        busy={false}
        error=""
        verb="Send 250 ℏ"
        onClose={vi.fn()}
        onApprove={onApprove}
      />,
    );

    expect(screen.getByText("What you're approving")).toBeTruthy();
    expect(screen.getByText("New, unknown address")).toBeTruthy();
    expect(screen.getByText("0.0.98")).toBeTruthy();
    expect(screen.getByText("543")).toBeTruthy();
    expect(screen.getByText(/Spending confirmation \(100 ℏ threshold\)/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Device passphrase"), { target: { value: "123456" } });
    const approveBtn = screen.getByRole("button", { name: "Send 250 ℏ" }) as HTMLButtonElement;
    expect(approveBtn.disabled).toBe(true);

    fireEvent.click(screen.getByLabelText(/I checked this new address/));
    expect(approveBtn.disabled).toBe(true);

    fireEvent.click(screen.getByLabelText(/I confirmed the amount and recipient/));
    expect(approveBtn.disabled).toBe(false);

    fireEvent.click(approveBtn);
    expect(onApprove).toHaveBeenCalledWith(false, "123456");
  });

  it("recognizes saved address book contacts without a new-address warning", () => {
    saveContact({ name: "Maya", account: "0.0.5554443" });
    wrap(
      <ApprovalModal
        open
        accountId="0.0.100001"
        summary={{
          action: "Send HBAR",
          amount: "10 ℏ",
          amountHbar: 10,
          recipient: "0.0.5554443",
          feeHbar: 0.0001,
        }}
        mode={{ kind: "device" }}
        bio={false}
        busy={false}
        error=""
        verb="Send 10 ℏ"
        onClose={vi.fn()}
        onApprove={vi.fn()}
      />,
    );
    expect(screen.getByText("Maya")).toBeTruthy();
    expect(screen.queryByText("New, unknown address")).toBeNull();
  });

  it("renders Transaction safety controls in SecurityOptions", () => {
    wrap(<SecurityOptions />);
    expect(screen.getByText("Transaction safety")).toBeTruthy();
    const input = screen.getByLabelText("Extra confirmation above (HBAR)") as HTMLInputElement;
    expect(input.value).toBe("100");
    fireEvent.change(input, { target: { value: "500" } });
    expect(getSecurityPreferences().confirmAboveHbar).toBe(500);
  });
});
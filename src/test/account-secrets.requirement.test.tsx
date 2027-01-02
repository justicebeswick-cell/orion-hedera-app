import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const WORDS = Array.from({ length: 24 }, (_, i) => `word${i + 1}`).join(" ");
const device = vi.hoisted(() => ({ audit: vi.fn() }));
vi.mock("@/lib/keystore", () => ({
  unlockKeystore: async (code: string) => { if (code !== "48291736") throw new Error("Wrong passphrase"); return "synthetic-private-key"; },
  revealRecoveryPhrase: async (code: string) => { if (code !== "48291736") throw new Error("Wrong passphrase"); return WORDS; },
  readKeystoreMeta: () => ({ accountId: "0.0.1001", publicKey: "made-up-public-key", kind: "ecdsa" }), keystoreHasPhrase: () => true, listSavedAccounts: () => [],
}));
vi.mock("@/lib/guard", () => ({ audit: device.audit }));
vi.mock("@/lib/clipboard", () => ({ copySensitive: vi.fn(async () => {}) }));
vi.mock("@/lib/biometric", () => ({ bioRemove: vi.fn() }));
vi.mock("@/lib/account", () => ({ useAccount: () => ({ id: "0.0.1001", bind: vi.fn() }) }));
vi.mock("@/components/email-recovery-link", () => ({ EmailRecoveryLink: () => null }));
vi.mock("@/components/aurion", () => ({ Panel: ({ children }: { children: React.ReactNode }) => <section>{children}</section>, Label: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2> }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));

import { AccountManager, SecretReveal } from "@/components/account-manager";

const tickAll = () => screen.getAllByRole("checkbox").forEach((box) => fireEvent.click(box));
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe("Recovery words are shown only after the warnings and the device code", () => {
  it("An owner in Accounts is offered recovery words instead of a raw private key", () => {
    render(<AccountManager />);
    expect(screen.getByRole("button", { name: /24 recovery words/ })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Private key/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /24 recovery words/ }));
    expect(screen.getByRole("button", { name: "Show my recovery words" })).toBeDisabled();
  });

  it("An owner who has not ticked every warning cannot ask to see their recovery words", () => {
    render(<SecretReveal onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Device code"), { target: { value: "48291736" } });
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    expect(screen.getByRole("button", { name: "Show my recovery words" })).toBeDisabled();
  });

  it("An owner who ticks every warning but enters the wrong device code sees no recovery words", async () => {
    render(<SecretReveal onClose={vi.fn()} />);
    tickAll();
    fireEvent.change(screen.getByLabelText("Device code"), { target: { value: "11111111" } });
    fireEvent.click(screen.getByRole("button", { name: "Show my recovery words" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That code is not right.");
    expect(screen.queryByTestId("secret-value")).not.toBeInTheDocument();
  });

  it("An owner who ticks every warning and enters their device code sees recovery words covered until they reveal them", async () => {
    render(<SecretReveal onClose={vi.fn()} />);
    tickAll();
    fireEvent.change(screen.getByLabelText("Device code"), { target: { value: "48291736" } });
    fireEvent.click(screen.getByRole("button", { name: "Show my recovery words" }));
    expect(await screen.findByTestId("secret-value")).not.toHaveTextContent("word1");
    fireEvent.click(screen.getByRole("button", { name: "Reveal" }));
    expect(screen.getByTestId("secret-value")).toHaveTextContent("word24");
    expect(screen.queryByText("synthetic-private-key")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.getByTestId("secret-value")).not.toHaveTextContent("word1");
    expect(device.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "reveal words" }));
  });

  it("An owner who passes the warnings and device code can read all 24 recovery words", async () => {
    render(<SecretReveal onClose={vi.fn()} />);
    tickAll();
    fireEvent.change(screen.getByLabelText("Device code"), { target: { value: "48291736" } });
    fireEvent.click(screen.getByRole("button", { name: "Show my recovery words" }));
    await screen.findByTestId("secret-value");
    expect(screen.queryByText("word24")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reveal" }));
    expect(screen.getByText("word1")).toBeInTheDocument();
    expect(screen.getByText("word24")).toBeInTheDocument();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const WORDS = Array.from({ length: 24 }, (_, i) => `word${i + 1}`).join(" ");
const device = vi.hoisted(() => ({ audit: vi.fn() }));
vi.mock("@/lib/keystore", () => ({
  unlockKeystore: async (code: string) => { if (code !== "48291736") throw new Error("Wrong passphrase"); return "synthetic-private-key"; },
  revealRecoveryPhrase: async (code: string) => { if (code !== "48291736") throw new Error("Wrong passphrase"); return WORDS; },
  readKeystoreMeta: () => null, keystoreHasPhrase: () => false, listSavedAccounts: () => [],
}));
vi.mock("@/lib/guard", () => ({ audit: device.audit }));
vi.mock("@/lib/clipboard", () => ({ copySensitive: vi.fn(async () => {}) }));
vi.mock("@/lib/biometric", () => ({ bioRemove: vi.fn() }));
vi.mock("@/lib/account", () => ({ useAccount: () => ({ id: null, bind: vi.fn() }) }));
vi.mock("@/components/verified-email", () => ({ VerifiedEmailCard: () => null }));
vi.mock("@/components/aurion", () => ({ Panel: ({ children }: { children: React.ReactNode }) => <section>{children}</section>, Label: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2> }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));

import { SecretReveal } from "@/components/account-manager";

const tickAll = () => screen.getAllByRole("checkbox").forEach((box) => fireEvent.click(box));
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe("The private key and recovery words are shown only after the warnings and the device code", () => {
  it("An owner who has not ticked every warning cannot ask to see their private key", () => {
    render(<SecretReveal kind="key" onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Device code"), { target: { value: "48291736" } });
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    expect(screen.getByRole("button", { name: "Show my private key" })).toBeDisabled();
  });

  it("An owner who ticks every warning but enters the wrong device code sees no key", async () => {
    render(<SecretReveal kind="key" onClose={vi.fn()} />);
    tickAll();
    fireEvent.change(screen.getByLabelText("Device code"), { target: { value: "11111111" } });
    fireEvent.click(screen.getByRole("button", { name: "Show my private key" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That code is not right.");
    expect(screen.queryByTestId("secret-value")).not.toBeInTheDocument();
  });

  it("An owner who ticks every warning and enters their device code sees the private key covered until they uncover it", async () => {
    render(<SecretReveal kind="key" onClose={vi.fn()} />);
    tickAll();
    fireEvent.change(screen.getByLabelText("Device code"), { target: { value: "48291736" } });
    fireEvent.click(screen.getByRole("button", { name: "Show my private key" }));
    expect(await screen.findByTestId("secret-value")).not.toHaveTextContent("synthetic-private-key");
    fireEvent.click(screen.getByRole("button", { name: "Uncover" }));
    expect(screen.getByTestId("secret-value")).toHaveTextContent("synthetic-private-key");
    expect(device.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "reveal key" }));
  });

  it("An owner who passes the warnings and device code can read all 24 recovery words", async () => {
    render(<SecretReveal kind="words" onClose={vi.fn()} />);
    tickAll();
    fireEvent.change(screen.getByLabelText("Device code"), { target: { value: "48291736" } });
    fireEvent.click(screen.getByRole("button", { name: "Show my recovery words" }));
    await screen.findByTestId("secret-value");
    expect(screen.queryByText("word24")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Uncover" }));
    expect(screen.getByText("word1")).toBeInTheDocument();
    expect(screen.getByText("word24")).toBeInTheDocument();
  });
});

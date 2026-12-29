import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LockGate } from "@/components/lock-gate";
import { saveKeystore } from "@/lib/keystore";
import { clearUnlock, markUnlocked, UNLOCKED } from "@/lib/lock";

// The router and network are external boundaries; the gate and unlock UI are real.
vi.mock("@tanstack/react-router", async (original) => ({
  ...await original<typeof import("@tanstack/react-router")>(),
  useNavigate: () => vi.fn(),
}));

const blob = JSON.stringify({ v: 2, salt: "synthetic-salt", iv: "synthetic-iv", ct: "synthetic-ciphertext", codeLength: 6 });
function show(pathname = "/") {
  return render(<QueryClientProvider client={new QueryClient()}><LockGate pathname={pathname}><p>Private wallet activity</p></LockGate></QueryClientProvider>);
}

beforeEach(() => {
  clearUnlock();
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("aurion.account", "0.0.1234");
  localStorage.setItem("aurion.keystore", blob);
});
afterEach(() => { cleanup(); clearUnlock(); localStorage.clear(); sessionStorage.clear(); });

describe("A device-key wallet stays hidden until its owner unlocks it", () => {
  it("A person cannot reveal wallet activity by editing the browser unlock marker", async () => {
    sessionStorage.setItem(UNLOCKED, "1");
    show();
    expect(await screen.findByRole("dialog", { name: "Unlock Orion" })).toBeVisible();
    expect(screen.queryByText("Private wallet activity")).not.toBeInTheDocument();
  });

  it("A person cannot reveal wallet activity by turning the lock setting off in browser storage", async () => {
    localStorage.setItem("aurion.lockOnClose", "0");
    sessionStorage.setItem(UNLOCKED, "1");
    show();
    expect(await screen.findByRole("dialog", { name: "Unlock Orion" })).toBeVisible();
    expect(screen.queryByText("Private wallet activity")).not.toBeInTheDocument();
  });

  it("The owner can navigate after a verified unlock without unlocking again", async () => {
    markUnlocked();
    const view = show();
    expect(await screen.findByText("Private wallet activity")).toBeVisible();
    view.rerender(<QueryClientProvider client={new QueryClient()}><LockGate pathname="/vault"><p>Private wallet activity</p></LockGate></QueryClientProvider>);
    expect(screen.getByText("Private wallet activity")).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "Unlock Orion" })).not.toBeInTheDocument();
  });

  it("The owner must unlock a different encrypted wallet before its activity appears", async () => {
    markUnlocked();
    show();
    expect(await screen.findByText("Private wallet activity")).toBeVisible();
    localStorage.setItem("aurion.keystore", JSON.stringify({ ...JSON.parse(blob), salt: "another-wallet" }));
    fireEvent(window, new Event("aurion-account"));
    expect(await screen.findByRole("dialog", { name: "Unlock Orion" })).toBeVisible();
    expect(screen.queryByText("Private wallet activity")).not.toBeInTheDocument();
  });

  it("A visitor can still read public security information without unlocking", async () => {
    show("/security");
    expect(await screen.findByText("Private wallet activity")).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "Unlock Orion" })).not.toBeInTheDocument();
  });

  it("A person returning from a public page must unlock before seeing wallet activity", async () => {
    const view = show("/security");
    expect(await screen.findByText("Private wallet activity")).toBeVisible();
    view.rerender(<QueryClientProvider client={new QueryClient()}><LockGate pathname="/vault"><p>Private wallet activity</p></LockGate></QueryClientProvider>);
    expect(await screen.findByRole("dialog", { name: "Unlock Orion" })).toBeVisible();
    expect(screen.queryByText("Private wallet activity")).not.toBeInTheDocument();
  });
  it("An owner can still unlock a legacy four-digit wallet and is prompted to upgrade", async () => {
    await saveKeystore("synthetic-unfunded-key", "4829", { publicKey: "synthetic", evm: "synthetic", accountId: "0.0.1234", codeLength: 4 });
    clearUnlock();
    show();
    expect(await screen.findByRole("dialog", { name: "Unlock Orion" })).toBeVisible();
    await waitFor(() => expect(screen.getByText(/Your existing code still works/)).toBeVisible());
    for (const digit of ["4", "8", "2", "9"]) fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${digit}$`) }));
    await waitFor(() => expect(screen.getByText("Private wallet activity")).toBeVisible(), { timeout: 15000 });
  });

});

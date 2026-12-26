import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
const native = vi.hoisted(() => ({ values: new Map<string, string>(), fail: false }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@aparajita/capacitor-secure-storage", () => ({
  KeychainAccess: { whenUnlockedThisDeviceOnly: 1 }, SecureStorage: {
    setKeyPrefix: vi.fn(async () => {}), setSynchronize: vi.fn(async () => {}), setDefaultKeychainAccess: vi.fn(async () => {}),
    getItem: vi.fn(async (key: string) => native.values.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => { if (!native.fail) native.values.set(key, value); }),
    removeItem: vi.fn(async (key: string) => { native.values.delete(key); }),
  },
}));
beforeEach(() => { vi.resetModules(); native.values.clear(); native.fail = false; localStorage.clear(); });
afterEach(cleanup);
describe("Native wallet migration preserves encrypted keys until secure storage is verified", () => {
  it("An owner sees the wallet only after both encrypted copies migrate successfully", async () => {
    localStorage.setItem("aurion.keystore", JSON.stringify({ ct: "synthetic-encrypted-key" }));
    localStorage.setItem("aurion.accounts", JSON.stringify({ "0.0.123": { blob: "synthetic-encrypted-copy" } }));
    const { WalletStorageGate } = await import("@/components/wallet-storage-gate");
    render(<WalletStorageGate><p>Wallet available</p></WalletStorageGate>);
    expect(await screen.findByText("Wallet available")).toBeInTheDocument();
    expect(native.values.get("aurion.keystore")).toContain("synthetic-encrypted-key");
    expect(native.values.get("aurion.accounts")).toContain("synthetic-encrypted-copy");
    expect(localStorage.getItem("aurion.keystore")).toBeNull();
    expect(localStorage.getItem("aurion.accounts")).toBeNull();
  });
  it("An owner keeps the original encrypted copy when secure storage cannot verify it", async () => {
    native.fail = true;
    const original = JSON.stringify({ ct: "synthetic-encrypted-key" });
    localStorage.setItem("aurion.keystore", original);
    const { WalletStorageGate } = await import("@/components/wallet-storage-gate");
    render(<WalletStorageGate><p>Wallet available</p></WalletStorageGate>);
    expect(await screen.findByRole("alert")).toHaveTextContent("not deleted");
    expect(screen.queryByText("Wallet available")).not.toBeInTheDocument();
    expect(localStorage.getItem("aurion.keystore")).toBe(original);
  });
  it("An owner keeps both conflicting wallet copies instead of silently overwriting either", async () => {
    const original = JSON.stringify({ ct: "legacy-copy" });
    localStorage.setItem("aurion.keystore", original);
    native.values.set("aurion.keystore", JSON.stringify({ ct: "secure-copy" }));
    const { WalletStorageGate } = await import("@/components/wallet-storage-gate");
    render(<WalletStorageGate><p>Wallet available</p></WalletStorageGate>);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(localStorage.getItem("aurion.keystore")).toBe(original);
    expect(native.values.get("aurion.keystore")).toContain("secure-copy");
  });
});

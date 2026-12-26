import { Capacitor } from "@capacitor/core";

const KEYS = ["aurion.keystore", "aurion.accounts"] as const;
type WalletStorageKey = typeof KEYS[number];
const cache = new Map<WalletStorageKey, string>();
let initialization: Promise<void> | undefined;
let ready = false;

export function nativeWalletStorage() { return Capacitor.isNativePlatform(); }

/** Load before mounting any wallet UI. Native reads never fall back to browser storage. */
export function initializeWalletStorage(): Promise<void> {
  if (!nativeWalletStorage()) return Promise.resolve();
  if (initialization) return initialization;
  initialization = (async () => {
    const { SecureStorage, KeychainAccess } = await import("@aparajita/capacitor-secure-storage");
    await SecureStorage.setKeyPrefix("orion-wallet_");
    await SecureStorage.setSynchronize(false);
    await SecureStorage.setDefaultKeychainAccess(KeychainAccess.whenUnlockedThisDeviceOnly);
    const migrated: WalletStorageKey[] = [];
    for (const key of KEYS) {
      let stored = await SecureStorage.getItem(key);
      const legacy = localStorage.getItem(key);
      if (stored !== null && legacy !== null && stored !== legacy) {
        throw new Error("Two different saved wallet copies were found. Keep your recovery backup and resolve the copies before upgrading; neither copy was deleted.");
      }
      if (stored === null && legacy !== null) {
        // Refuse malformed data without deleting the recoverable original.
        JSON.parse(legacy);
        await SecureStorage.setItem(key, legacy);
        stored = await SecureStorage.getItem(key);
        if (stored !== legacy) throw new Error("Wallet migration could not be verified. Your original saved wallet has not been removed.");
      }
      if (stored !== null) cache.set(key, stored);
      if (legacy !== null) migrated.push(key);
    }
    // Delete only after BOTH active and saved-account copies have been verified.
    for (const key of migrated) localStorage.removeItem(key);
    ready = true;
  })().catch((error: unknown) => { initialization = undefined; ready = false; cache.clear(); throw error; });
  return initialization;
}

export function readWalletStorage(key: WalletStorageKey): string | null {
  if (!nativeWalletStorage()) return localStorage.getItem(key);
  if (!ready) throw new Error("Secure wallet storage is not ready.");
  return cache.get(key) ?? null;
}

export async function writeWalletStorage(key: WalletStorageKey, value: string | null): Promise<void> {
  if (!nativeWalletStorage()) {
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    return;
  }
  await initializeWalletStorage();
  const { SecureStorage } = await import("@aparajita/capacitor-secure-storage");
  if (value === null) await SecureStorage.removeItem(key); else await SecureStorage.setItem(key, value);
  if (await SecureStorage.getItem(key) !== value) throw new Error("Saving the encrypted wallet could not be verified. Please try again.");
  if (value === null) cache.delete(key); else cache.set(key, value);
}

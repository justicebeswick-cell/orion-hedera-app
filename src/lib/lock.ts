import { readWalletStorage } from "@/lib/wallet-storage";
// App lock: wallet contents stay hidden until the owner proves it's them in this window.
// Unlock authority lives only in memory and is bound to the encrypted wallet revision;
// browser markers can revoke a verified session but can never grant one, so editing
// storage cannot reveal the wallet. Minimizing or switching apps does NOT lock.
// Shared storage reads preserve revision checks on both web and native without importing keystore.ts.

export const UNLOCKED = "aurion.unlocked";
let verifiedWallet: string | null = null;

function walletRevision(): string | null {
  const blob = readWalletStorage("aurion.keystore");
  if (!blob) return null;
  try {
    const { v, salt, iv, ct } = JSON.parse(blob);
    return JSON.stringify([v, salt, iv, ct]);
  } catch { return blob; }
}

export function markUnlocked() {
  verifiedWallet = walletRevision();
  sessionStorage.setItem(UNLOCKED, "1");
}

export function clearUnlock() {
  verifiedWallet = null;
  sessionStorage.removeItem(UNLOCKED);
}

/** True only while this window holds authority from a real unlock of the current wallet. */
export function hasVerifiedSession(): boolean {
  const rev = walletRevision();
  return verifiedWallet !== null && rev !== null && verifiedWallet === rev;
}

/** True when the wallet should stay hidden until the owner proves it's them. */
export function needsUnlock(): boolean {
  if (!localStorage.getItem("aurion.account")) return false; // nobody signed in
  if (!readWalletStorage("aurion.keystore")) return false; // watch-only: no passphrase to check
  // The marker may revoke a verified session, but can never authorize one.
  if (sessionStorage.getItem(UNLOCKED) !== "1") return true;
  return !hasVerifiedSession();
}

// App lock: when the app is fully closed, the next open asks for Face ID or the
// device passphrase before the wallet shows. Minimizing or switching apps does NOT
// lock — verified unlock authority lives in memory, not editable browser storage.
// Self-contained on purpose: no imports, so keystore.ts can mark unlocks without a cycle.

const LOCK = "aurion.lockOnClose";
export const UNLOCKED = "aurion.unlocked";
let verifiedWallet: string | null = null;

function walletRevision(): string | null {
  const blob = localStorage.getItem("aurion.keystore");
  if (!blob) return null;
  try {
    const { v, salt, iv, ct } = JSON.parse(blob);
    return JSON.stringify([v, salt, iv, ct]);
  } catch { return blob; }
}

/** Default on: the owner asked for a lock on reopen. */
export function lockOnClose(): boolean {
  return localStorage.getItem(LOCK) !== "0";
}
export function setLockOnClose(v: boolean) {
  localStorage.setItem(LOCK, v ? "1" : "0");
}

export function markUnlocked() {
  verifiedWallet = walletRevision();
  sessionStorage.setItem(UNLOCKED, "1");
}

export function clearUnlock() {
  verifiedWallet = null;
  sessionStorage.removeItem(UNLOCKED);
}

/** True when the wallet should stay hidden until the owner proves it's them. */
export function needsUnlock(): boolean {
  if (!lockOnClose()) return false;
  if (!localStorage.getItem("aurion.account")) return false; // nobody signed in
  if (!localStorage.getItem("aurion.keystore")) return false; // watch-only: no passphrase to check
  // The marker may revoke a verified session, but can never grant one.
  return sessionStorage.getItem(UNLOCKED) !== "1" || verifiedWallet !== walletRevision();
}

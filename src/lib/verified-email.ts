// Verified email for a wallet: proves the owner controls an inbox and, if they choose,
// keeps an encrypted backup they can fetch on a new phone. The backup is encrypted on this
// device with a passphrase that is never sent; the server only ever holds ciphertext.
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

export type WalletEmailLink = { publicKey: string; accountId: string | null; backup: string | null; backupSavedAt: string | null };

const PENDING = "orion.email.pending";
const PUBLIC_KEY = /^[0-9a-f]{64,66}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Snapshot = { ready: boolean; email: string | null };
let snapshot: Snapshot = { ready: false, email: null };
const serverSnapshot: Snapshot = { ready: false, email: null };
const listeners = new Set<() => void>();
let started = false;

function publish(email: string | null) {
  if (snapshot.ready && snapshot.email === email) return;
  snapshot = { ready: true, email };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    supabase.auth.onAuthStateChange((_event, session) => publish(session?.user.email ?? null));
    void supabase.auth.getSession().then(({ data }) => publish(data.session?.user.email ?? null));
  }
  return () => { listeners.delete(listener); };
}

/** The email this device has confirmed, or null. `ready` is false until the first check finishes. */
export function useVerifiedEmail(): Snapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
}

export function isEmail(value: string) {
  return EMAIL.test(value.trim());
}

/** Emails a confirmation link that returns to `returnPath` in this browser. */
export async function sendVerificationLink(email: string, returnPath: string, walletPublicKey?: string) {
  const address = email.trim().toLowerCase();
  if (!isEmail(address)) throw new Error("Enter a valid email address.");
  if (!returnPath.startsWith("/") || returnPath.startsWith("//")) throw new Error("Invalid return page.");
  const { error } = await supabase.auth.signInWithOtp({ email: address, options: { emailRedirectTo: `${window.location.origin}${returnPath}`, shouldCreateUser: true } });
  if (error) throw new Error(/rate|seconds/i.test(error.message) ? "Please wait a minute before asking for another email." : "The email could not be sent. Check the address and try again.");
  try { if (walletPublicKey) localStorage.setItem(PENDING, walletPublicKey); else localStorage.removeItem(PENDING); } catch { /* storage unavailable */ }
}

/** The wallet that asked for the last confirmation email, so it can be linked when the owner returns. */
export function takePendingWallet(publicKey: string): boolean {
  try {
    if (localStorage.getItem(PENDING) !== publicKey) return false;
    localStorage.removeItem(PENDING);
    return true;
  } catch { return false; }
}

const toLink = (row: { public_key: string; account_id: string | null; backup: string | null; backup_saved_at: string | null }): WalletEmailLink =>
  ({ publicKey: row.public_key, accountId: row.account_id, backup: row.backup, backupSavedAt: row.backup_saved_at });

/** Every wallet the signed-in email has verified. Access rules return only the caller's own rows. */
export async function listWalletLinks(): Promise<WalletEmailLink[]> {
  const { data, error } = await supabase.from("wallet_email_links").select("public_key, account_id, backup, backup_saved_at").order("created_at", { ascending: false });
  if (error) throw new Error("Your verified wallets could not be loaded. Try again.");
  return data.map(toLink);
}

async function userId() {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("Confirm your email first.");
  return id;
}

/** Marks this wallet as verified by the signed-in email; keeps any backup already saved. */
export async function linkWallet(publicKey: string, accountId: string | null) {
  if (!PUBLIC_KEY.test(publicKey)) throw new Error("This wallet cannot be verified.");
  const user_id = await userId();
  const { error } = await supabase.from("wallet_email_links").upsert({ user_id, public_key: publicKey, account_id: accountId, updated_at: new Date().toISOString() }, { onConflict: "user_id,public_key" });
  if (error) throw new Error("This wallet could not be verified. Try again.");
}

/** Stores an already-encrypted backup file for this wallet. Never pass anything unencrypted. */
export async function saveWalletBackup(publicKey: string, accountId: string | null, encryptedJson: string) {
  if (!PUBLIC_KEY.test(publicKey)) throw new Error("This wallet cannot be backed up.");
  let parsed: { format?: unknown; ct?: unknown; publicKey?: unknown; privHex?: unknown };
  try { parsed = JSON.parse(encryptedJson); } catch { throw new Error("The backup could not be prepared."); }
  if (parsed.format !== "orion-encrypted-backup" || typeof parsed.ct !== "string" || parsed.publicKey !== publicKey || "privHex" in parsed) throw new Error("Only an encrypted Orion backup of this wallet can be saved.");
  const user_id = await userId();
  const now = new Date().toISOString();
  const { error } = await supabase.from("wallet_email_links").upsert({ user_id, public_key: publicKey, account_id: accountId, backup: JSON.stringify(parsed), backup_saved_at: now, updated_at: now }, { onConflict: "user_id,public_key" });
  if (error) throw new Error("The backup could not be saved. Try again.");
}

export async function removeWalletBackup(publicKey: string) {
  const { error } = await supabase.from("wallet_email_links").update({ backup: null, backup_saved_at: null, updated_at: new Date().toISOString() }).eq("public_key", publicKey);
  if (error) throw new Error("The backup could not be removed. Try again.");
}

export async function unlinkWallet(publicKey: string) {
  const { error } = await supabase.from("wallet_email_links").delete().eq("public_key", publicKey);
  if (error) throw new Error("The verification could not be removed. Try again.");
}

export async function signOutEmail() {
  await supabase.auth.signOut({ scope: "local" });
}

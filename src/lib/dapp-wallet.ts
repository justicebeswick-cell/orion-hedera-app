// Browser-only. Orion acting as a WalletConnect v2 wallet for Hedera mainnet dApps.
import type { Wallet as HederaWeb3Wallet } from "@hashgraph/hedera-wallet-connect";
import { WC_PROJECT_ID } from "./walletconnect";
import { readKeystoreMeta, unlockKeystore } from "./keystore";
import { IS_TESTNET, NETWORK } from "./network";
import { WALLET_CONNECTION_ICON } from "./themed-icon";

export type Proposal = { kind: "proposal"; id: number; name: string; url: string; icon?: string; methods: string[]; verify: "verified" | "unverified" | "mismatch" | "scam"; raw: any };
export type ReqPreview = {
  action: string;
  amountHbar?: number;
  recipient?: string;
  feeHbar?: number;
  memo?: string;
  warnings: string[];
  /** High-risk request (allowances, key changes, deletions, raw bytes): red banner and countdown. */
  danger?: string;
};
export type Req = { kind: "request"; id: number; topic: string; dapp: string; method: string; lines: string[]; preview: ReqPreview; raw: any };
export type Session = { topic: string; name: string; url: string; icon?: string };
export type State = { ready: boolean; error: string; pending: (Proposal | Req)[]; sessions: Session[] };

let state: State = { ready: false, error: "", pending: [], sessions: [] };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const snapshot = () => state;

let wallet: HederaWeb3Wallet | null = null;
let init: Promise<HederaWeb3Wallet> | null = null;

function refreshSessions() {
  if (!wallet) return;
  set({ sessions: Object.values(wallet.getActiveSessions()).map((s: any) => ({ topic: s.topic, name: s.peer.metadata.name, url: s.peer.metadata.url, icon: s.peer.metadata.icons?.[0] })) });
}

function describe(body: any, method: string): { lines: string[]; preview: ReqPreview } {
  const fallbackAction = method.replace("hedera_", "").replace(/([A-Z])/g, " $1").trim() || "App signature request";
  if (!body) return { lines: [fallbackAction], preview: { action: fallbackAction, warnings: [] } };
  if (typeof body === "string") {
    const text = body.length > 200 ? body.slice(0, 200) + "…" : body;
    return {
      lines: ["Sign a message", text],
      preview: { action: "Sign a text message", memo: text, warnings: ["Only sign messages from apps you trust."] },
    };
  }
  if (body instanceof Uint8Array) {
    return {
      lines: ["Sign transaction bytes (not submitted by Orion)"],
      preview: {
        action: "Sign raw transaction bytes",
        warnings: ["This dApp asked to sign raw transaction bytes. Only approve if you trust the app."],
        danger: "Orion can't decode these bytes. Signing blindly can give away your funds.",
      },
    };
  }
  const name = body.constructor?.name?.replace("Transaction", "") ?? "Transaction";
  const action = name.replace(/([a-z])([A-Z])/g, "$1 $2");
  const out = [`Action: ${action}`];
  let amountHbar: number | undefined;
  let recipient: string | undefined;
  let feeHbar: number | undefined;
  let memo: string | undefined;
  const warnings: string[] = [];
  const danger = riskOf(name);
  try {
    const t = body.hbarTransfers;
    if (t?.size) {
      t.forEach((v: any, k: any) => {
        const addr = k.toString();
        out.push(`${addr}: ${v.toString()}`);
        const num = typeof v.toBigNumber === "function" ? Number(v.toBigNumber().toString()) : Number.parseFloat(v.toString());
        if (Number.isFinite(num) && num > 0) {
          recipient = recipient ?? addr;
          amountHbar = (amountHbar ?? 0) + num;
        }
      });
    }
    if (body.contractId) out.push(`Contract: ${body.contractId.toString()}`);
    if (body.gas) out.push(`Gas limit: ${body.gas.toString()}`);
    if (body.payableAmount && !body.payableAmount.isZero?.()) {
      out.push(`Pays: ${body.payableAmount.toString()}`);
      const num = typeof body.payableAmount.toBigNumber === "function"
        ? Number(body.payableAmount.toBigNumber().toString())
        : Number.parseFloat(body.payableAmount.toString());
      if (Number.isFinite(num) && num > 0) amountHbar = (amountHbar ?? 0) + num;
    }
    if (body.tokenIds?.length) out.push(`Tokens: ${body.tokenIds.map((x: any) => x.toString()).join(", ")}`);
    if (body.maxTransactionFee) {
      out.push(`Max network fee: ${body.maxTransactionFee.toString()}`);
      const f = typeof body.maxTransactionFee.toBigNumber === "function"
        ? Number(body.maxTransactionFee.toBigNumber().toString())
        : Number.parseFloat(body.maxTransactionFee.toString());
      if (Number.isFinite(f) && f > 0) feeHbar = f;
    }
    if (body.transactionMemo) {
      memo = String(body.transactionMemo);
      out.push(`Memo: ${memo}`);
    }
  } catch { /* best-effort summary */ }
  return {
    lines: out,
    preview: {
      action,
      ...(amountHbar !== undefined ? { amountHbar } : {}),
      ...(recipient ? { recipient } : {}),
      ...(feeHbar !== undefined ? { feeHbar } : {}),
      ...(memo ? { memo } : {}),
      warnings,
      ...(danger ? { danger } : {}),
    },
  };
}

/** Transaction types that can hand over control of funds or the account. */
export function riskOf(name: string): string | undefined {
  if (/Allowance/i.test(name)) return "This grants another account permission to spend your HBAR, tokens or NFTs.";
  if (/^AccountUpdate/i.test(name)) return "This can change your account's keys or settings and lock you out.";
  if (/^AccountDelete/i.test(name)) return "This deletes your account and sends its balance elsewhere.";
  if (/Freeze|SystemDelete|KeyUpdate|TokenUpdate/i.test(name)) return "This changes control settings and may not be reversible.";
  return undefined;
}

/** WalletConnect Verify API result for a connection request. */
export function verifyOf(ctx: any): Proposal["verify"] {
  const v = ctx?.verified;
  if (v?.isScam) return "scam";
  if (v?.validation === "VALID") return "verified";
  if (v?.validation === "INVALID") return "mismatch";
  return "unverified";
}

export async function startWallet() {
  if (!WC_PROJECT_ID) { set({ error: "WalletConnect is not configured" }); throw new Error("WalletConnect is not configured"); }
  if (wallet) return wallet;
  init ??= (async () => {
    const wc = await import("@hashgraph/hedera-wallet-connect");
    const w = await wc.Wallet.create(WC_PROJECT_ID, {
      name: "Orion", description: "A Hedera Wallet", url: window.location.origin, icons: [`${window.location.origin}${WALLET_CONNECTION_ICON}`],
    }, [IS_TESTNET ? wc.HederaChainId.Testnet : wc.HederaChainId.Mainnet]);
    w.on("session_proposal", (p: any) => {
      const m = p.params.proposer.metadata;
      const ns = { ...p.params.requiredNamespaces, ...p.params.optionalNamespaces };
      const methods = Object.values(ns).flatMap((n: any) => n.methods ?? []);
      set({ pending: [...state.pending, { kind: "proposal", id: p.id, name: m.name, url: m.url, icon: m.icons?.[0], methods, verify: verifyOf(p.verifyContext), raw: p }] });
    });
    w.on("session_request", (e: any) => {
      try {
        const parsed = w.parseSessionRequest(e);
        const s = w.getActiveSessions()[e.topic];
        const described = describe(parsed.body, parsed.method);
        set({ pending: [...state.pending, { kind: "request", id: e.id, topic: e.topic, dapp: s?.peer.metadata.name ?? "dApp", method: parsed.method, lines: described.lines, preview: described.preview, raw: e }] });
      } catch (err) { void w.rejectSessionRequest(e, { code: 5100, message: (err as Error).message }); }
    });
    w.on("session_delete", refreshSessions);
    wallet = w; refreshSessions(); set({ ready: true, error: "" });
    return w;
  })();
  return init;
}

const drop = (id: number) => set({ pending: state.pending.filter((p) => p.id !== id) });

export async function pair(uri: string) {
  if (!/^wc:[0-9a-f]+@2\?/i.test(uri.trim())) throw new Error("Not a WalletConnect v2 link");
  const w = await startWallet();
  await w.core.pairing.pair({ uri: uri.trim() });
}

export async function approveProposal(p: Proposal, accountId: string) {
  const w = await startWallet();
  await w.buildAndApproveSession([`${NETWORK.caipChainId}:${accountId}`], p.raw);
  drop(p.id); refreshSessions();
}
export async function rejectProposal(p: Proposal) {
  const w = await startWallet();
  await w.rejectSession({ id: p.id, reason: { code: 5000, message: "User rejected" } });
  drop(p.id);
}

export async function approveRequest(r: Req, accountId: string, passphrase: string) {
  const w = await startWallet();
  const meta = readKeystoreMeta();
  if (!meta || meta.accountId !== accountId) throw new Error("Signing failed: no device key for this account");
  let raw: string;
  try { raw = await unlockKeystore(passphrase); } catch { throw new Error("Device key did not unlock. Check the code."); }
  const wc = await import("@hashgraph/hedera-wallet-connect");
  const sdk = await import("@hiero-ledger/sdk");
  const key = meta.kind === "ed25519" ? sdk.PrivateKey.fromStringED25519(raw) : sdk.PrivateKey.fromStringECDSA(raw);
  const signer = w.getHederaWallet(IS_TESTNET ? wc.HederaChainId.Testnet : wc.HederaChainId.Mainnet, accountId, key.toStringDer());
  await w.executeSessionRequest(r.raw, signer);
  drop(r.id);
}
export async function rejectRequest(r: Req) {
  const w = await startWallet();
  await w.rejectSessionRequest(r.raw, { code: 5000, message: "User rejected" });
  drop(r.id);
}

export async function disconnect(topic: string) {
  const w = await startWallet();
  await w.disconnectSession({ topic, reason: { code: 6000, message: "User disconnected" } });
  refreshSessions();
}

const BM = "orion.bookmarks";
export const DEFAULT_BOOKMARKS = [
  { name: "SaucerSwap", url: "https://www.saucerswap.finance" },
  { name: "SentX", url: "https://sentx.io" },
  { name: "HashScan", url: `${NETWORK.hashscan}` },
];
export function readBookmarks(): { name: string; url: string }[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(BM) ?? "null");
    if (!Array.isArray(saved)) return DEFAULT_BOOKMARKS;
    // Kabila closed its products, so its saved shortcut is dropped rather than left as a dead link.
    return saved.filter((row): row is { name: string; url: string } => !!row && typeof row.name === "string" && typeof row.url === "string" && /^https:\/\//.test(row.url) && !/(^|\.)kabila\.app$/.test(new URL(row.url).hostname));
  } catch { return DEFAULT_BOOKMARKS; }
}
export function saveBookmarks(b: { name: string; url: string }[]) { localStorage.setItem(BM, JSON.stringify(b)); }

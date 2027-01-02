import { checkSend, readBlocklist, recordSend } from "./guard";
// Browser-only. Orion acting as a WalletConnect v2 wallet for Hedera mainnet dApps.
import type { Wallet as HederaWeb3Wallet } from "@hashgraph/hedera-wallet-connect";
import { WC_PROJECT_ID } from "./walletconnect";
import { readKeystoreMeta, unlockKeystore } from "./keystore";
import { IS_TESTNET, NETWORK } from "./network";
import { WALLET_CONNECTION_ICON } from "./themed-icon";
import { MIRROR } from "./hedera";
import { decodeHbarMoves } from "./schedules";

export type Proposal = { kind: "proposal"; id: number; name: string; url: string; icon?: string; methods: string[]; verify: "verified" | "unverified" | "mismatch" | "scam"; raw: any };
export type ReqPreview = {
  action: string;
  blocked?: boolean;
  amountHbar?: number;
  recipient?: string;
  feeHbar?: number;
  memo?: string;
  warnings: string[];
  /** High-risk request (allowances, key changes, deletions, raw bytes): red banner and countdown. */
  danger?: string;
};
export type Req = { kind: "request"; id: number; topic: string; dapp: string; method: string; lines: string[]; preview: ReqPreview; raw: any; resolved?: ResolvedSchedule };
/** An existing schedule read from Hedera so its full effect can be shown before the owner adds a signature. */
export type ResolvedSchedule = { scheduleId: string; moves: { account: string; tinybars: bigint }[]; memo: string; expiresAt: string; body: string };

/** Load the schedule an app wants signed. Returns a reason string when its effect cannot be shown in full. */
export async function resolveSchedule(scheduleId: string): Promise<ResolvedSchedule | string> {
  try {
    const r = await fetch(`${MIRROR}/api/v1/schedules/${encodeURIComponent(scheduleId)}`);
    if (!r.ok) return "The schedule could not be loaded from Hedera.";
    const j = await r.json();
    if (j.schedule_id !== scheduleId) return "Hedera returned a different schedule.";
    if (j.deleted) return "This schedule was already cancelled.";
    if (j.executed_timestamp) return "This schedule already ran.";
    const body = typeof j.transaction_body === "string" ? j.transaction_body : "";
    const moves = decodeHbarMoves(body);
    if (!moves) return "This schedule is not a plain HBAR transfer, so its complete effect cannot be shown.";
    const expires = Number(j.expiration_time) * 1000;
    return { scheduleId, moves, memo: typeof j.memo === "string" ? j.memo : "", expiresAt: Number.isFinite(expires) ? new Date(expires).toISOString() : "", body };
  } catch { return "The schedule could not be loaded from Hedera."; }
}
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

export function describe(body: any, method: string, depth = 0, resolved?: ResolvedSchedule): { lines: string[]; preview: ReqPreview } {
  const blocked = (reason: string, lines: string[] = []) => ({ lines: ["Approval blocked", ...lines, reason], preview: { action: "Undecoded request", blocked: true, danger: reason, warnings: ["Reject this request. Ask the app for a supported, fully decoded transaction."] } });
  if (!body || body instanceof Uint8Array || depth > 3) return blocked("Orion cannot fully decode this request. Blind signing is disabled.");
  if (typeof body === "string") {
    if (!/SignMessage/i.test(method)) return blocked("Unexpected message in a transaction request.");
    return { lines: ["Sign a message", body], preview: { action: "Sign a text message", memo: body, warnings: ["Only sign messages from apps you trust."] } };
  }
  const names: Record<string, string> = { cryptoTransfer: "Transfer", cryptoApproveAllowance: "AccountAllowanceApprove", cryptoUpdateAccount: "AccountUpdate", cryptoDelete: "AccountDelete", tokenAssociate: "TokenAssociate", tokenDissociate: "TokenDissociate", scheduleCreate: "ScheduleCreate", scheduleDelete: "ScheduleDelete", scheduleSign: "ScheduleSign" };
  let name = "";
  try { name = names[body._getTransactionDataCase?.()] ?? ""; } catch { return blocked("The transaction type could not be decoded."); }
  const supported = ["Transfer", "AccountAllowanceApprove", "AccountUpdate", "AccountDelete", "TokenAssociate", "TokenDissociate", "ScheduleCreate", "ScheduleDelete", "ScheduleSign"];
  if (!supported.includes(name)) return blocked(`Unsupported ${name || "transaction"}. Its complete effects cannot be verified.`);
  const action = name.replace(/([a-z])([A-Z])/g, "$1 $2");
  const lines = [`Action: ${action}`];
  let amountHbar = 0;
  let recipient: string | undefined;
  let feeHbar: number | undefined;
  let danger = riskOf(name);
  try {
    const text = (v: any) => { if (v == null) throw new Error("Missing decoded value"); return v.toString(); };
    const owner = (v: any) => v == null ? "transaction payer" : text(v);
    if (body.maxTransactionFee) {
      lines.push(`Max network fee: ${text(body.maxTransactionFee)}`);
      feeHbar = Number(body.maxTransactionFee.toBigNumber().toString());
      if (!Number.isFinite(feeHbar)) throw new Error("Invalid fee");
    }
    if (body.transactionMemo) lines.push(`Memo: ${body.transactionMemo}`);
    if (name === "Transfer") {
      for (const [account, value] of body.hbarTransfers) {
        const amount = Number(value.toBigNumber().toString());
        if (!Number.isFinite(amount)) throw new Error("Invalid HBAR amount");
        lines.push(`HBAR ${amount < 0 ? "sender" : "recipient"} ${text(account)}: ${text(value)}`);
        if (amount > 0) { amountHbar += amount; recipient ??= text(account); }
      }
      for (const [token, accounts] of body.tokenTransfers) for (const [account, units] of accounts) {
        const n = BigInt(text(units));
        lines.push(`Token ${text(token)} ${n < 0n ? "sender" : "recipient"} ${text(account)}: ${n} base units`);
      }
      for (const [token, transfers] of body.nftTransfers) for (const t of transfers) lines.push(`NFT ${text(token)} #${text(t.serial)}: sender ${text(t.sender)} → recipient ${text(t.recipient)}${t.isApproved ? " (allowance transfer)" : ""}`);
      if (body.hbarTransfersList?.some((t: any) => t.isApproved)) { lines.push("HBAR includes an allowance-funded movement."); danger = "This transfer spends an existing allowance."; }
      if (lines.length <= 2) throw new Error("No movements decoded");
    }
    if (name === "AccountAllowanceApprove") {
      danger = riskOf(name);
      for (const t of body.hbarApprovals) lines.push(`HBAR allowance: owner ${owner(t.ownerAccountId)} → spender ${text(t.spenderAccountId)} · amount ${text(t.amount)}`);
      for (const t of body.tokenApprovals) lines.push(`Token ${text(t.tokenId)} allowance: owner ${owner(t.ownerAccountId)} → spender ${text(t.spenderAccountId)} · amount ${text(t.amount)} base units`);
      for (const t of body.tokenNftApprovals) lines.push(`NFT ${text(t.tokenId)} allowance: owner ${owner(t.ownerAccountId)} → spender ${text(t.spenderAccountId)} · ${t.allSerials || t.serialNumbers == null ? "ALL serials" : "serials " + t.serialNumbers.map(text).join(", ")} · delegating spender ${t.delegatingSpender ? text(t.delegatingSpender) : "none"}`);
    }
    if (name === "AccountUpdate") {
      lines.push(`Account: ${text(body.accountId)}`);
      for (const field of ["key", "receiverSignatureRequired", "expirationTime", "autoRenewPeriod", "proxyAccountId", "accountMemo", "maxAutomaticTokenAssociations", "stakedAccountId", "stakedNodeId", "declineStakingRewards"]) if (body[field] != null) lines.push(`${field === "key" ? "New public key" : field}: ${text(body[field])}`);
    }
    if (name === "AccountDelete") lines.push(`Delete account ${text(body.accountId)} → remaining balance recipient ${text(body.transferAccountId)}`);
    if (name === "TokenAssociate" || name === "TokenDissociate") lines.push(`Account ${text(body.accountId)} · tokens ${body.tokenIds.map(text).join(", ")}`);
    if (name === "ScheduleDelete" || name === "ScheduleSign") lines.push(`Schedule: ${text(body.scheduleId)}`);
    if (name === "ScheduleSign") {
      if (!resolved || resolved.scheduleId !== text(body.scheduleId)) return blocked("The scheduled inner transaction has not been resolved. Schedule signing is disabled.", lines);
      lines.push("Scheduled inner transaction (read from Hedera):", "Action: Transfer");
      for (const move of resolved.moves) {
        const hbar = Number(move.tinybars) / 1e8;
        lines.push(`HBAR ${hbar < 0 ? "sender" : "recipient"} ${move.account}: ${hbar} ℏ`);
        if (hbar > 0) { amountHbar += hbar; recipient ??= move.account; }
      }
      if (resolved.memo) lines.push(`Schedule memo: ${resolved.memo}`);
      if (resolved.expiresAt) lines.push(`Schedule expiry: ${resolved.expiresAt}`);
      danger = "Your signature lets this scheduled transfer run once every required party has signed.";
    }
    if (name === "ScheduleCreate") {
      lines.push(`Schedule admin public key: ${body.adminKey ? text(body.adminKey) : "none"}`);
      lines.push(`Schedule expiry: ${body.expirationTime ? text(body.expirationTime) : "network default"} · wait for expiry: ${body.waitForExpiry}`);
      const inner = describe(body._scheduledTransaction, method, depth + 1);
      lines.push("Scheduled inner transaction:", ...inner.lines);
      if (inner.preview.blocked) return blocked("The scheduled inner transaction could not be fully decoded.", lines);
      amountHbar = inner.preview.amountHbar ?? 0; recipient = inner.preview.recipient;
      danger = inner.preview.danger ?? danger;
    }
    return { lines, preview: { action, warnings: [], ...(amountHbar ? { amountHbar } : {}), ...(recipient ? { recipient } : {}), ...(feeHbar !== undefined ? { feeHbar } : {}), ...(danger ? { danger } : {}) } };
  } catch { return blocked("Some transaction fields could not be decoded. Approval is disabled.", lines); }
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
        const add = (resolved?: ResolvedSchedule | string) => {
          const found = typeof resolved === "object" ? resolved : undefined;
          const described = describe(parsed.body, parsed.method, 0, found);
          const lines = typeof resolved === "string" ? [...described.lines, resolved] : described.lines;
          set({ pending: [...state.pending, { kind: "request", id: e.id, topic: e.topic, dapp: s?.peer.metadata.name ?? "dApp", method: parsed.method, lines, preview: described.preview, raw: e, ...(found ? { resolved: found } : {}) }] });
        };
        const body: any = parsed.body;
        let isScheduleSign = false;
        try { isScheduleSign = typeof body === "object" && !(body instanceof Uint8Array) && body?._getTransactionDataCase?.() === "scheduleSign" && !!body.scheduleId; } catch { /* described as undecoded below */ }
        if (isScheduleSign) void resolveSchedule(body.scheduleId.toString()).then(add, () => add());
        else add();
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
  if (r.preview.blocked) throw new Error("Approval blocked: this request cannot be fully decoded.");
  const w = await startWallet();
  const decoded = w.parseSessionRequest(r.raw);
  // A schedule is read again at approval time: it must still be live and identical to what was reviewed.
  let fresh: ResolvedSchedule | undefined;
  if (r.resolved) {
    const again = await resolveSchedule(r.resolved.scheduleId);
    if (typeof again === "string") throw new Error(`Approval blocked: ${again}`);
    if (again.body !== r.resolved.body) throw new Error("Approval blocked: the schedule changed after you reviewed it.");
    fresh = again;
    for (const move of again.moves) {
      if (move.tinybars <= 0n || move.account === accountId) continue;
      const reason = await checkSend(accountId, move.account, Number(move.tinybars) / 1e8);
      if (reason) throw new Error(reason);
    }
  }
  if (describe(decoded.body, decoded.method, 0, fresh).preview.blocked) throw new Error("Approval blocked: this request cannot be fully decoded.");
  const body = decoded.body;
  if (body && typeof body === "object" && !(body instanceof Uint8Array)) {
    const blockedIds = new Set(readBlocklist());
    const tx = body as any;
    for (const [account, value] of tx.hbarTransfers ?? []) {
      const amount = Number(value.toBigNumber().toString());
      if (amount > 0) { const reason = await checkSend(accountId, account.toString(), amount); if (reason) throw new Error(reason); }
    }
    for (const [, transfers] of tx.nftTransfers ?? []) for (const t of transfers) if (blockedIds.has(t.recipient.toString())) throw new Error("Recipient is on your blocked list.");
    for (const [, transfers] of tx.tokenTransfers ?? []) for (const [account, amount] of transfers) if (BigInt(amount.toString()) > 0n && blockedIds.has(account.toString())) throw new Error("Recipient is on your blocked list.");
    for (const t of [...(tx.hbarApprovals ?? []), ...(tx.tokenApprovals ?? []), ...(tx.tokenNftApprovals ?? [])]) if (blockedIds.has(t.spenderAccountId?.toString())) throw new Error("Spender is on your blocked list.");
  }
  const meta = readKeystoreMeta();
  if (!meta || meta.accountId !== accountId) throw new Error("Signing failed: no device key for this account");
  let raw: string;
  try { raw = await unlockKeystore(passphrase); } catch { throw new Error("Device key did not unlock. Check the code."); }
  const wc = await import("@hashgraph/hedera-wallet-connect");
  const sdk = await import("@hiero-ledger/sdk");
  const key = meta.kind === "ed25519" ? sdk.PrivateKey.fromStringED25519(raw) : sdk.PrivateKey.fromStringECDSA(raw);
  const signer = w.getHederaWallet(IS_TESTNET ? wc.HederaChainId.Testnet : wc.HederaChainId.Mainnet, accountId, key.toStringDer());
  await w.executeSessionRequest(r.raw, signer);
  // Count HBAR this account just sent through a connected app toward the daily limit right away.
  let sent = 0;
  if (body && typeof body === "object" && !(body instanceof Uint8Array)) {
    for (const [account, value] of (body as any).hbarTransfers ?? []) {
      const amount = Number(value.toBigNumber().toString());
      if (amount < 0 && account.toString() === accountId) sent -= amount;
    }
  }
  if (sent > 0) recordSend({ from: accountId, amount: sent });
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

import { confirmedReceipt, requireResolvedTransactions, sendTracked, trackedSubmit } from "./transaction-status";
import { MIRROR } from "./hedera";
import { createHederaClient, IS_TESTNET } from "./network";
import { readKeystoreMeta, unlockKeystore } from "./keystore";
import { canClaimReward, paidRewardForAccount } from "./rewards";
import { isAnalyticsOptedOut } from "./analytics";
import { mirrorFetch } from "./mirror-fetch";
import { writeCachedNodes, writeCachedRewards, writeCachedStake } from "./wallet-cache";

async function get<T>(path: string): Promise<T> {
  const r = await mirrorFetch(MIRROR + path).catch(() => { throw new Error("Hedera unreachable"); });
  if (!r.ok) throw new Error(`Mirror node returned ${r.status}`);
  return r.json();
}

export type StakeInfo = {
  stakedNodeId: number | null;
  stakedAccountId: string | null;
  declineReward: boolean;
  pendingReward: number;
  stakePeriodStart: string | null;
  balance: number;
};

export async function getStakeInfo(id: string): Promise<StakeInfo> {
  const a = await get<any>(`/api/v1/accounts/${id}?limit=1`);
  const info = {
    stakedNodeId: a.staked_node_id ?? null,
    stakedAccountId: a.staked_account_id ?? null,
    declineReward: !!a.decline_reward,
    pendingReward: a.pending_reward ?? 0,
    stakePeriodStart: a.stake_period_start ?? null,
    balance: a.balance?.balance ?? 0,
  };
  writeCachedStake(id, info);
  return info;
}

export type Reward = { amount: number; timestamp: string };
export async function getRewards(id: string, days?: number): Promise<Reward[]> {
  if (days != null) {
    const end = Math.floor(Date.now() / 1000);
    const start = end - days * 24 * 60 * 60;
    const out: Reward[] = [];
    let next: string | null = `/api/v1/accounts/${id}/rewards?limit=100&order=desc&timestamp=gte:${start}&timestamp=lte:${end}`;
    while (next) {
      const page: { rewards: Reward[]; links: { next: string | null } } = await get(next);
      out.push(...page.rewards);
      next = page.links.next;
    }
    writeCachedRewards(id, out);
    return out;
  }
  const r = await get<{ rewards: Reward[] }>(`/api/v1/accounts/${id}/rewards?limit=25&order=desc`);
  return r.rewards;
}

export type Node = {
  node_id: number;
  description: string;
  stake: number;
  stake_rewarded: number;
  max_stake: number;
  reward_rate_start: number;
};
export async function getNodes(): Promise<Node[]> {
  const out: Node[] = [];
  let next: string | null = `/api/v1/network/nodes?limit=25&order=asc`;
  while (next) {
    const r: { nodes: Node[]; links: { next: string | null } } = await get(next);
    out.push(...r.nodes);
    next = r.links.next;
  }
  writeCachedNodes(out);
  return out;
}

/** Approx annual reward rate from tinybar-per-hbar-per-day. */
export const apr = (n: Node) => ((n.reward_rate_start / 1e8) * 365 * 100).toFixed(2) + "%";

/** Numeric annual reward rate (e.g. 0.025 for 2.5%). */
export function aprRate(n: Node | undefined): number {
  if (!n || !Number.isFinite(n.reward_rate_start) || n.reward_rate_start <= 0) return 0;
  return (n.reward_rate_start / 1e8) * 365;
}

/** Estimated annual staking rewards in HBAR for a balance in tinybar. */
export function estimateAnnualRewardHbar(balanceTinybar: number | undefined, node: Node | undefined): number {
  if (!balanceTinybar || balanceTinybar <= 0 || !node) return 0;
  return (balanceTinybar / 1e8) * aprRate(node);
}

/** Node stake fill percentage (0–100). */
export function nodeStakeFillPct(n: Node): number {
  return n.max_stake > 0 ? Math.min(100, (n.stake / n.max_stake) * 100) : 0;
}

/** Plain-language node details for display. */
export function describeNode(n: Node): {
  uptimeLabel: string;
  commissionLabel: string;
  capacityLabel: string;
  fillPct: number;
  isFull: boolean;
} {
  const fillPct = nodeStakeFillPct(n);
  const isFull = fillPct >= 99.5;
  return {
    uptimeLabel: "Status not verified",
    commissionLabel: "Commission not provided",
    capacityLabel: isFull ? "At max stake" : fillPct >= 85 ? "Nearly full" : "Open for staking",
    fillPct,
    isFull,
  };
}

/**
 * Pick a sensible default node: highest reward rate among nodes comfortably
 * below max stake (< 85% full), breaking ties by lowest stake fill.
 */
export function pickRecommendedNode(nodes: Node[]): Node | null {
  if (!nodes.length) return null;
  const open = nodes.filter((n) => nodeStakeFillPct(n) < 85);
  const pool = open.length ? open : nodes;
  return (
    [...pool].sort((a, b) => {
      if (b.reward_rate_start !== a.reward_rate_start) return b.reward_rate_start - a.reward_rate_start;
      return nodeStakeFillPct(a) - nodeStakeFillPct(b);
    })[0] ?? null
  );
}

export const MAX_FEE_HBAR = 2;

/** Trigger native staking payout without changing the staking target or reward preference. */
export async function claimStakingRewards(accountId: string, passphrase: string) {
  await requireResolvedTransactions(accountId);
  const info = await getStakeInfo(accountId);
  if (!canClaimReward(info.pendingReward)) throw new Error("Reward claim: no pending rewards available");
  if (info.declineReward) throw new Error("Reward claim: this account declines staking rewards");
  if (info.stakedNodeId === null) throw new Error("Reward claim: this account is not staked directly to a node");
  const { signMode, deviceKey } = await import("./signer");
  const mode = signMode(accountId);
  if (mode.kind === "none") throw new Error("Reward claim: connect this account's wallet or key");
  let txId: string;
  if (mode.kind === "wallet") {
    const { getWcSigner } = await import("./walletconnect");
    const signer = await getWcSigner(accountId);
    if (!signer) throw new Error("Wallet session ended. Reconnect your wallet.");
    const sdk = await import("@hiero-ledger/sdk");
    const tx = await new sdk.AccountUpdateTransaction()
      .setAccountId(accountId)
      .setTransactionId(sdk.TransactionId.generate(accountId))
      .setTransactionMemo("orion:v1 claim rewards")
      .setMaxTransactionFee(new sdk.Hbar(MAX_FEE_HBAR))
      .freezeWithSigner(signer);
    const response = await trackedSubmit(accountId, tx, () => tx.executeWithSigner(signer));
    const receipt = await confirmedReceipt(accountId, response, () => response.getReceiptWithSigner(signer));
    if (receipt.status.toString() !== "SUCCESS") throw new Error(`Account update failed: ${receipt.status}`);
    txId = response.transactionId.toString();
  } else {
    const sdk = await import("@hashgraph/sdk");
    const key = await deviceKey(accountId, passphrase);
    const client = createHederaClient(sdk).setOperator(accountId, key);
    try {
      const response = await sendTracked(accountId, client, new sdk.AccountUpdateTransaction()
        .setAccountId(accountId)
        .setTransactionId(sdk.TransactionId.generate(accountId))
        .setTransactionMemo("orion:v1 claim rewards")
        .setMaxTransactionFee(new sdk.Hbar(MAX_FEE_HBAR))
        );
      const receipt = await confirmedReceipt(accountId, response, () => response.getReceipt(client));
      if (receipt.status.toString() !== "SUCCESS") throw new Error(`Account update failed: ${receipt.status}`);
      txId = response.transactionId.toString();
    } finally { client.close(); }
  }
  try {
    if (!IS_TESTNET && !isAnalyticsOptedOut()) window.__lovableEvents?.track?.("project.transaction_confirmed", { kind: "claim" });
  } catch { /* Measurement cannot change a confirmed claim result. */ }
  // A successful account update is not proof that Hedera paid a reward.
  const consensus = await waitForConsensus(txId);
  const paidTinybar = consensus ? paidRewardForAccount(consensus.staking_reward_transfers, accountId) : null;
  const { audit } = await import("./guard");
  try { audit({ action: "claim-rewards", detail: `${accountId} · ${paidTinybar === null ? "payout unconfirmed" : `${paidTinybar} tinybar paid`}`, ok: true, txId }); } catch { /* Storage failure must not suggest a confirmed transaction failed. */ }
  return { txId, timestamp: consensus?.consensus_timestamp ?? null, paidTinybar };
}

/** Sign and submit an AccountUpdate setting the staked node. Returns transaction id. */
export async function redelegate(accountId: string, nodeId: number, passphrase: string) {
  await requireResolvedTransactions(accountId);
  const sdk = await import("@hashgraph/sdk");
  const { getWcSigner } = await import("./walletconnect");
  const signer = await getWcSigner(accountId);
  if (signer) {
    const h = await import("@hiero-ledger/sdk");
    try {
      const tx = await new h.AccountUpdateTransaction()
        .setAccountId(accountId)
        .setStakedNodeId(nodeId)
        .setDeclineStakingReward(false)
        .setMaxTransactionFee(new h.Hbar(MAX_FEE_HBAR))
        .freezeWithSigner(signer);
      const resp = await trackedSubmit(accountId, tx, () => tx.executeWithSigner(signer));
      const receipt = await confirmedReceipt(accountId, resp, () => resp.getReceiptWithSigner(signer));
      if (receipt.status.toString() !== "SUCCESS") throw new Error(`Account update failed: ${receipt.status}`);
      try {
        if (!IS_TESTNET && !isAnalyticsOptedOut()) window.__lovableEvents?.track?.("project.transaction_confirmed", { kind: "stake" });
      } catch { /* Measurement cannot change a confirmed stake result. */ }
      return resp.transactionId.toString();
    } catch (e) {
      throw new Error(`Account update on mainnet failed: ${(e as Error).message ?? "rejected in wallet"}`);
    }
  }
  const meta = readKeystoreMeta();
  if (!meta || meta.accountId !== accountId) throw new Error("No key for this account on this device");
  const raw = await unlockKeystore(passphrase);
  const key = meta.kind === "ed25519" ? sdk.PrivateKey.fromStringED25519(raw) : sdk.PrivateKey.fromStringECDSA(raw);
  const client = createHederaClient(sdk).setOperator(accountId, key);
  try {
    const tx = await new sdk.AccountUpdateTransaction()
      .setAccountId(accountId)
      .setStakedNodeId(nodeId)
      .setDeclineStakingReward(false)
      .setMaxTransactionFee(new sdk.Hbar(MAX_FEE_HBAR))
      .freezeWith(client)
      .sign(key);
    const resp = await sendTracked(accountId, client, tx);
    const receipt = await confirmedReceipt(accountId, resp, () => resp.getReceipt(client));
    if (receipt.status.toString() !== "SUCCESS") throw new Error(`Account update failed: ${receipt.status}`);
    try {
      if (!IS_TESTNET && !isAnalyticsOptedOut()) window.__lovableEvents?.track?.("project.transaction_confirmed", { kind: "stake" });
    } catch { /* Measurement cannot change a confirmed stake result. */ }
    return resp.transactionId.toString();
  } catch (e) {
    const msg = (e as Error).message ?? "";
    if (/fetch|network|UNAVAILABLE/i.test(msg)) throw new Error("Hedera unreachable");
    throw new Error(`Account update on mainnet failed: ${msg}`);
  } finally {
    client.close();
  }
}

/** Poll the mirror node for consensus timestamp of a transaction id. */
export async function waitForConsensus(txId: string) {
  const [acct, rest] = txId.split("@");
  const mirrorId = `${acct}-${(rest ?? "").replace(".", "-")}`;
  for (let i = 0; i < 15; i++) {
    try {
      const r = await get<{ transactions: { consensus_timestamp: string; result: string; staking_reward_transfers?: { account: string; amount: number }[] }[] }>(
        `/api/v1/transactions/${mirrorId}`,
      );
      if (r.transactions?.[0]) return r.transactions[0];
    } catch { /* not indexed yet */ }
    await new Promise((res) => setTimeout(res, 2000));
  }
  return null;
}

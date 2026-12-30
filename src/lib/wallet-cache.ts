import type { QueryClient } from "@tanstack/react-query";
import type { getAccount } from "./hedera";
import type { Node, Reward, StakeInfo } from "./staking";

export type CachedAccount = Awaited<ReturnType<typeof getAccount>>;

const ACCOUNT_KEY = (id: string) => `orion.lastAcct.${id}`;
const STAKE_KEY = (id: string) => `orion.lastStake.${id}`;
const REWARDS_KEY = (id: string) => `orion.lastRewards.${id}`;
const NODES_KEY = "orion.lastNodes";
const RATE_KEY = "orion.lastHbarUsd";

function readJson<T>(key: string): T | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full */
  }
}

export function readCachedAccount(id: string | null | undefined): CachedAccount | undefined {
  if (!id) return undefined;
  return readJson<CachedAccount>(ACCOUNT_KEY(id));
}

export function writeCachedAccount(id: string, account: CachedAccount) {
  writeJson(ACCOUNT_KEY(id), account);
}

export function readCachedStake(id: string | null | undefined): StakeInfo | undefined {
  if (!id) return undefined;
  return readJson<StakeInfo>(STAKE_KEY(id)) ?? stakeFromAccount(readCachedAccount(id));
}

export function writeCachedStake(id: string, info: StakeInfo) {
  writeJson(STAKE_KEY(id), info);
}

export function readCachedRewards(id: string | null | undefined): Reward[] | undefined {
  if (!id) return undefined;
  return readJson<Reward[]>(REWARDS_KEY(id));
}

export function writeCachedRewards(id: string, rewards: Reward[]) {
  writeJson(REWARDS_KEY(id), rewards);
}

export function readCachedNodes(): Node[] | undefined {
  return readJson<Node[]>(NODES_KEY);
}

export function writeCachedNodes(nodes: Node[]) {
  writeJson(NODES_KEY, nodes);
}

export function readCachedRate(): number | undefined {
  const value = readJson<number>(RATE_KEY);
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

export function writeCachedRate(rate: number) {
  if (Number.isFinite(rate) && rate > 0) writeJson(RATE_KEY, rate);
}

export function stakeFromAccount(account: CachedAccount | undefined): StakeInfo | undefined {
  if (!account) return undefined;
  return {
    stakedNodeId: account.stakedNode ?? null,
    stakedAccountId: account.stakedAccountId ?? null,
    declineReward: !!account.declineReward,
    pendingReward: account.pendingReward ?? 0,
    stakePeriodStart: account.stakePeriodStart ?? null,
    balance: account.tinybar ?? 0,
  };
}

export function stakePlaceholder(
  id: string | null | undefined,
  client?: QueryClient,
): StakeInfo | undefined {
  if (!id) return undefined;
  const liveStake = client?.getQueryData<StakeInfo>(["stake", id]);
  if (liveStake) return liveStake;
  const liveAccount = client?.getQueryData<CachedAccount>(["acct", id]);
  return (
    readCachedStake(id) ?? stakeFromAccount(liveAccount) ?? stakeFromAccount(readCachedAccount(id))
  );
}

export function accountPlaceholder(
  id: string | null | undefined,
  client?: QueryClient,
): CachedAccount | undefined {
  if (!id) return undefined;
  return client?.getQueryData<CachedAccount>(["acct", id]) ?? readCachedAccount(id);
}

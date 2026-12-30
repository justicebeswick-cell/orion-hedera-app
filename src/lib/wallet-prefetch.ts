import type { QueryClient } from "@tanstack/react-query";
import { getAccount, getTransactions, hbarUsdLive } from "./hedera";
import { heldTokens } from "./portfolio";
import { REFRESH_MS } from "./refresh";
import { getNodes, getRewards, getStakeInfo } from "./staking";
import {
  accountPlaceholder,
  readCachedNodes,
  readCachedRate,
  readCachedRewards,
  stakePlaceholder,
  writeCachedAccount,
  writeCachedNodes,
  writeCachedRate,
  writeCachedRewards,
  writeCachedStake,
} from "./wallet-cache";

const warmed = new Set<string>();

async function prefetchAccount(client: QueryClient, id: string) {
  await client.prefetchQuery({
    queryKey: ["acct", id],
    queryFn: async () => {
      const account = await getAccount(id);
      writeCachedAccount(id, account);
      return account;
    },
  });
}

/** Warm the queries every main tab needs so the next tap paints known values immediately. */
export async function prefetchWalletQueries(client: QueryClient, id: string | null | undefined) {
  if (!id) return;
  if (warmed.has(id)) return;
  warmed.add(id);

  const account = accountPlaceholder(id, client);
  if (account) client.setQueryData(["acct", id], account);
  const stake = stakePlaceholder(id, client);
  if (stake) client.setQueryData(["stake", id], stake);
  const rewards = readCachedRewards(id);
  if (rewards) client.setQueryData(["rewards", id, 30], rewards);
  const nodes = readCachedNodes();
  if (nodes) client.setQueryData(["nodes"], nodes);
  const rate = readCachedRate();
  if (rate) client.setQueryData(["hbar-usd"], rate);

  await Promise.allSettled([
    prefetchAccount(client, id),
    client.prefetchQuery({
      queryKey: ["stake", id],
      queryFn: async () => {
        const info = await getStakeInfo(id);
        writeCachedStake(id, info);
        return info;
      },
    }),
    client.prefetchQuery({
      queryKey: ["nodes"],
      staleTime: 600_000,
      queryFn: async () => {
        const list = await getNodes();
        writeCachedNodes(list);
        return list;
      },
    }),
    client.prefetchQuery({
      queryKey: ["rewards", id, 30],
      queryFn: async () => {
        const list = await getRewards(id, 30);
        writeCachedRewards(id, list);
        return list;
      },
    }),
    client.prefetchQuery({
      queryKey: ["hbar-usd"],
      queryFn: async () => {
        const next = await hbarUsdLive();
        writeCachedRate(next);
        return next;
      },
    }),
    client.prefetchQuery({
      queryKey: ["txs", id],
      queryFn: () => getTransactions(id),
    }),
    client.prefetchQuery({
      queryKey: ["portfolio", id],
      queryFn: () => heldTokens(id),
    }),
  ]);
}

export function prefetchTabQueries(
  client: QueryClient,
  id: string | null | undefined,
  path: string,
) {
  if (!id) return;
  if (path === "/stake") {
    void client.prefetchQuery({ queryKey: ["stake", id], queryFn: () => getStakeInfo(id) });
    void client.prefetchQuery({ queryKey: ["nodes"], queryFn: getNodes, staleTime: 600_000 });
    void client.prefetchQuery({ queryKey: ["rewards", id, 30], queryFn: () => getRewards(id, 30) });
    return;
  }
  if (path === "/vault" || path === "/") {
    void client.prefetchQuery({ queryKey: ["acct", id], queryFn: () => getAccount(id) });
    void client.prefetchQuery({ queryKey: ["portfolio", id], queryFn: () => heldTokens(id) });
    void client.prefetchQuery({ queryKey: ["hbar-usd"], queryFn: hbarUsdLive });
  }
}

export const WALLET_STALE_MS = REFRESH_MS;

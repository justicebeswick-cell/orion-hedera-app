import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, EyeOff, Gift } from "lucide-react";
import { SignButton } from "@/components/aurion";
import { EmptyBalancePrompt } from "@/components/empty-balance";
import { getPendingAirdrops, getTokenInfo, tokenAmount, type PendingAirdrop } from "@/lib/airdrops";
import { audit } from "@/lib/guard";
import { getAccount, HASHSCAN } from "@/lib/hedera";
import { fmtAmount } from "@/lib/display";
import { REFRESH_MS } from "@/lib/refresh";
import { assessTokenSafety, hideToken, useHiddenTokens } from "@/lib/safety";
import { listTokens } from "@/lib/swap";

function Row({ a, verifiedIds }: { a: PendingAirdrop; verifiedIds: Set<string> }) {
  const info = useQuery({ queryKey: ["token-info", a.token_id], queryFn: () => getTokenInfo(a.token_id), staleTime: 3600000 });
  const name = info.data?.name || a.token_id;
  const what = a.serial_number ? `NFT #${a.serial_number}` : info.data ? `${fmtAmount(tokenAmount(a.amount, info.data.decimals))} ${info.data.symbol}` : "…";
  const risk = assessTokenSafety({
    id: a.token_id,
    symbol: info.data?.symbol,
    name: info.data?.name,
    verified: verifiedIds.has(a.token_id),
  });
  return <li className="py-2 text-sm">
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="truncate font-semibold">{name}</p>
          {risk.level === "suspicious" && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-destructive/40 bg-destructive/15 px-1.5 py-0.5 text-[10px] font-medium text-destructive">
              <AlertTriangle size={10} /> Suspicious
            </span>
          )}
          {risk.level === "unknown" && (
            <span className="shrink-0 rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
              Unverified
            </span>
          )}
        </div>
        <p className="truncate text-xs text-muted-foreground">{what} · from {a.sender_id}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="font-mono text-xs text-muted-foreground">{a.token_id}</span>
        {risk.level !== "verified" && (
          <button
            type="button"
            aria-label={`Hide incoming ${name}`}
            title="Ignore and hide this token"
            onClick={() => hideToken(a.token_id)}
            className="rounded-full p-1 text-muted-foreground hover:bg-background/60 hover:text-foreground"
          >
            <EyeOff size={13} />
          </button>
        )}
      </div>
    </div>
    {risk.level === "suspicious" && risk.reason && (
      <p className="mt-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1 text-[11px] text-destructive">
        {risk.reason}
      </p>
    )}
  </li>;
}

export function IncomingTokens({ accountId, tinybar }: { accountId: string; tinybar?: number | null }) {
  const cache = useQueryClient();
  const q = useQuery({ queryKey: ["airdrops", accountId], queryFn: () => getPendingAirdrops(accountId), refetchInterval: REFRESH_MS, retry: 1 });
  const acct = useQuery({ queryKey: ["acct", accountId], queryFn: () => getAccount(accountId), enabled: tinybar === undefined && !!accountId, retry: false });
  const catalog = useQuery({ queryKey: ["swap-tokens"], queryFn: listTokens, staleTime: 10 * 60_000 });
  const verifiedIds = new Set(catalog.data?.filter((t) => t.verified).map((t) => t.id));
  const hiddenIds = useHiddenTokens();
  const items = (q.data ?? []).filter((a) => !hiddenIds.includes(a.token_id)).slice(0, 10);
  if (!items.length) return null;
  const balanceTinybar = tinybar !== undefined ? tinybar : (acct.data?.tinybar ?? null);
  const empty = balanceTinybar === 0;
  const single = items.length === 1;
  const hasUnverified = items.some((a) => !verifiedIds.has(a.token_id));
  return <section aria-label="Incoming tokens" className="panel mb-4 border-primary/40 bg-primary/10 p-4 backdrop-blur-xl">
    <div className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-primary">
      <Gift size={17} />
      {single ? "Allow this token in your wallet" : `Allow ${items.length} tokens in your wallet`}
    </div>
    <p className="mb-2 text-xs text-muted-foreground">
      Hedera requires your permission before a new token can enter your wallet. Only allow tokens you recognize.
    </p>
    <ul className="divide-y divide-border">{items.map((a) => <Row key={`${a.sender_id}/${a.token_id}/${a.serial_number ?? 0}`} a={a} verifiedIds={verifiedIds} />)}</ul>
    <div className="mb-3 mt-2.5 flex items-center justify-between rounded-lg bg-background/40 px-3 py-2 text-xs">
      <span className="text-muted-foreground">Estimated network fee</span>
      <span className="font-medium text-foreground tnum">~0.05 ℏ (max 2 ℏ)</span>
    </div>
    {empty ? (
      <EmptyBalancePrompt
        compact
        title="Add HBAR to allow this token"
        description="Allowing a new token on Hedera costs a tiny network fee. Buy HBAR first so you can accept it."
      />
    ) : (
    <SignButton
      accountId={accountId}
      verb={single ? "Allow token in wallet" : `Allow ${items.length} tokens in wallet`}
      review={{
        action: single ? "Allow token in wallet" : `Allow ${items.length} tokens in wallet`,
        amount: items.map((a) => a.token_id).join(", "),
        feeHbar: 0.05 * items.length,
        warnings: hasUnverified
          ? ["One or more incoming tokens are unverified. Only allow tokens you expected — ignore spam airdrops."]
          : undefined,
      }}
      run={async (pass) => {
      const { claimAirdrops } = await import("@/lib/signer");
      const detail = items.map((a) => a.serial_number ? `${a.token_id} #${a.serial_number}` : a.token_id).join(", ");
      try {
        const txId = await claimAirdrops(accountId, items, pass);
        audit({ action: "Token claim", detail, ok: true, txId });
        for (const key of [["airdrops", accountId], ["acct", accountId], ["nfts", accountId]]) await cache.invalidateQueries({ queryKey: key });
        return txId;
      } catch (e) { audit({ action: "Token claim", detail: `${detail} · ${(e as Error).message}`, ok: false }); throw e; }
    }} done={(txId) => <><p className="font-semibold text-success">{single ? "Token allowed in your wallet" : "Tokens allowed in your wallet"}</p><a href={`${HASHSCAN}/transaction/${txId}`} target="_blank" rel="noreferrer" className="mt-2 block break-all text-xs text-foreground">View transaction ↗</a></>} />
    )}
  </section>;
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowLeftRight, CalendarCheck, LockKeyhole, Search } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts";
import { nodeCompany, NodeLogo } from "@/components/node-logo";
import { Button } from "@/components/ui/button";
import { HbarLogo } from "@/components/hbar";
import { Shell, Panel, Label, BindAccount, SealRing } from "@/components/aurion";
import { ClaimRewards } from "@/components/claim-rewards";
import { EmptyBalancePrompt } from "@/components/empty-balance";
import { FirstTimeTip } from "@/components/first-time-tip";
import { useAccount } from "@/lib/account";
import { readKeystoreMeta } from "@/lib/keystore";
import { connectedWallet } from "@/lib/walletconnect";
import { hbar, hbarUsdLive, fmtTs, HASHSCAN } from "@/lib/hedera";
import { fmtAmount, fmtUsd } from "@/lib/display";
import { usePreferences } from "@/lib/preferences";
import { REFRESH_MS } from "@/lib/refresh";
import {
  getStakeInfo,
  getRewards,
  getNodes,
  apr,
  describeNode,
  estimateAnnualRewardHbar,
  pickRecommendedNode,
  redelegate,
  waitForConsensus,
  MAX_FEE_HBAR,
  type Node,
  type Reward,
} from "@/lib/staking";

export const Route = createFileRoute("/stake")({
  head: () => ({
    meta: [
      { title: "Stake — Orion" },
      { name: "description", content: "See which Hedera node you stake to, track your rewards, and switch nodes anytime without locking your HBAR." },
      { property: "og:title", content: "Stake — Orion" },
      { property: "og:description", content: "Earn rewards on your HBAR while keeping full control of your wallet." },
      { property: "og:url", content: "https://orion-hedera.app/stake" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://orion-hedera.app/stake" }],
  }),
  component: Stake,
});

const fill = (n: Node) => (n.max_stake > 0 ? Math.min(100, (n.stake / n.max_stake) * 100) : 0);
const M = (t: number) => (t / 1e8 / 1e6).toFixed(0) + "M";

function StakeFill({ n }: { n: Node }) {
  const pct = fill(n);
  const full = pct >= 99.5;
  return (
    <div className="mt-1.5">
      <div className="h-1 w-full overflow-hidden rounded-full bg-graphite">
        <div className={`h-full rounded-full ${full ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} />
      </div>
      <p className={`mt-1 text-[11px] tnum ${full ? "text-destructive" : "text-muted-foreground"}`}>
        {full ? "At max stake" : `${pct.toFixed(0)}% of max`} · {M(n.stake)} / {M(n.max_stake)} ℏ
      </p>
    </div>
  );
}

const nodeName = (n?: Node) => nodeCompany(n?.description) || n?.description?.trim() || (n ? `Node ${n.node_id}` : "");

function RewardChart({ rewards }: { rewards: Reward[] }) {
  const gradient = useId().replace(/:/g, "");
  const daily = new Map<string, number>();
  for (const reward of [...rewards].reverse()) {
    const day = new Date(Number(reward.timestamp) * 1000).toISOString().slice(0, 10);
    daily.set(day, (daily.get(day) ?? 0) + reward.amount / 1e8);
  }
  const data = [...daily].map(([day, amount]) => ({ day, amount }));
  return <div className="stake-reward-chart">
    {data.length ? <ResponsiveContainer width="100%" height={104}>
      <AreaChart data={data} margin={{ top: 12, right: 5, bottom: 4, left: 5 }}>
        <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={0.4} /><stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} /></linearGradient></defs>
        <Tooltip content={({ active, payload }) => active && payload?.[0] ? <div className="performance-tooltip text-xs">{String(payload[0].payload.day)} · {fmtAmount(Number(payload[0].value), { maximumFractionDigits: 4 })} ℏ</div> : null} />
        <Area type="monotone" dataKey="amount" stroke="var(--stake-chart-line)" strokeWidth={2} fill={`url(#${gradient})`} isAnimationActive={false} dot={data.length === 1 ? { r: 3 } : false} />
      </AreaChart>
    </ResponsiveContainer> : <div className="stake-chart-empty">No paid rewards yet</div>}
    <div className="stake-chart-caption"><span>{data[0]?.day ?? "—"}</span><span>Daily paid rewards</span><span>{data[data.length - 1]?.day ?? "—"}</span></div>
  </div>;
}

function Stake() {
  usePreferences();
  const { id, ready, bind } = useAccount();
  const [hasKey, setHasKey] = useState(false);
  const [wallet, setWallet] = useState<string | null>(null);
  useEffect(() => {
    setHasKey(readKeystoreMeta()?.accountId === id && !!id);
    const w = connectedWallet();
    setWallet(w && w.id === id ? w.wallet : null);
  }, [id]);
  const info = useQuery({ queryKey: ["stake", id], queryFn: () => id ? getStakeInfo(id) : Promise.reject(new Error("No account selected")), enabled: !!id, refetchInterval: REFRESH_MS });
  const rewards = useQuery({ queryKey: ["rewards", id], queryFn: () => id ? getRewards(id) : Promise.reject(new Error("No account selected")), enabled: !!id, refetchInterval: 30_000 });
  const nodes = useQuery({ queryKey: ["nodes"], queryFn: getNodes, staleTime: 600_000 });
  const rate = useQuery({ queryKey: ["hbar-usd"], queryFn: hbarUsdLive, refetchInterval: REFRESH_MS });
  const [pick, setPick] = useState<Node | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "capacity" | "commission">("all");
  const nodeSearch = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const changeNode = () => { picker.current?.scrollIntoView({ behavior: "smooth", block: "start" }); nodeSearch.current?.focus({ preventScroll: true }); };

  if (!ready) return <Shell title="Stake"><div /></Shell>;
  if (!id) return <Shell title="Stake"><BindAccount onBind={bind} /></Shell>;

  const current = nodes.data?.find((n) => n.node_id === info.data?.stakedNodeId);
  const recommended = nodes.data ? pickRecommendedNode(nodes.data) : null;
  const targetNode = current ?? recommended ?? undefined;
  const estAnnualHbar = estimateAnnualRewardHbar(info.data?.balance, targetNode);
  const estAnnualLocal = rate.data && estAnnualHbar > 0 ? fmtUsd(estAnnualHbar * rate.data) : null;
  const paid = rewards.data?.reduce((s, r) => s + r.amount, 0) ?? 0;
  const noHbar = info.data?.balance === 0;
  const sortedNodes = nodes.data
    ? [...nodes.data].sort((a, b) => {
        if (a.node_id === recommended?.node_id) return -1;
        if (b.node_id === recommended?.node_id) return 1;
        return a.node_id - b.node_id;
      })
    : [];

  const visibleNodes = sortedNodes.filter((n) => {
    const matches = `${nodeName(n)} ${n.node_id}`.toLowerCase().includes(search.trim().toLowerCase());
    return matches && (filter !== "capacity" || !describeNode(n).isFull);
  });

  return (
    <Shell title="Stake" className="stake-screen">
      <div className="stake-heading"><h1>Stake</h1><p>Earn on your HBAR without locking it. Spend or switch nodes anytime.</p></div>
      <FirstTimeTip tip="stake" />
      {noHbar && (
        <div className="mb-4">
          <EmptyBalancePrompt
            title="Add HBAR to earn staking rewards"
            description="Your wallet has no HBAR yet. Buy or receive HBAR to stake to a Hedera node and start earning daily rewards."
          />
        </div>
      )}
      <div className="stake-layout">
      <div className="stake-summary-column">
      <section className="stake-hero">
        {info.isError ? (
          <p className="text-sm text-destructive">{(info.error as Error).message}</p>
        ) : info.data?.stakedNodeId != null ? (
          <div className="stake-current">
            <span className="stake-logo"><NodeLogo description={current?.description} size={30} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Staking to {nodeName(current) || `Node ${info.data.stakedNodeId}`}</p>
              <p className="stake-current-detail tnum"><span className="text-success">Active</span> · Node {info.data.stakedNodeId} · 0% commission</p>
            </div>
            {current && <span className="stake-apr tnum">{apr(current)} est. APR</span>}
          </div>
        ) : info.data?.stakedAccountId ? (
          <p className="text-lg">Account {info.data.stakedAccountId}</p>
        ) : (
          <p className="text-lg text-muted-foreground">{info.data ? "Not staking" : "—"}</p>
        )}
        {info.data?.declineReward && <p className="mt-2 text-xs text-destructive">Rewards are declined on this account.</p>}

        <div className="stake-annual">
            <p className="stake-eyebrow">{current ? "Estimated yearly reward" : "Estimated yearly · recommended"}</p>
            <strong className="tnum">
              {targetNode && info.data ? `~${fmtAmount(estAnnualHbar, { maximumFractionDigits: 2 })}` : "—"} <HbarLogo size={13} />
            </strong>
            <span className="mt-1 block text-xs text-muted-foreground tnum">{estAnnualLocal && <>≈ {estAnnualLocal} a year · </>}{info.data ? `${fmtAmount(info.data.balance / 1e8, { maximumFractionDigits: 2 })} ℏ in your account` : "Reading balance…"}</span>
        </div>
        <div className="stake-stats">
          <div>
            <p>Pending reward</p>
            <strong className="text-flare tnum">{info.data ? fmtAmount(info.data.pendingReward / 1e8, { maximumFractionDigits: 2 }) : "—"} <HbarLogo size={13} /></strong>
            {rate.data && info.data && info.data.pendingReward > 0 && (
              <span className="mt-0.5 block text-xs text-muted-foreground tnum">≈ {fmtUsd((info.data.pendingReward / 1e8) * rate.data)}</span>
            )}
          </div>
          <div>
            <p>Paid (last 25)</p>
            <strong className="tnum">{rewards.data ? fmtAmount(paid / 1e8, { maximumFractionDigits: 2 }) : "—"} <HbarLogo size={13} /></strong>
          </div>
        </div>
        {rewards.isError ? <p className="stake-note text-destructive">Reward history unavailable. Please try again.</p> : rewards.isLoading ? <div className="stake-chart-empty">Reading rewards…</div> : <RewardChart rewards={rewards.data ?? []} />}
        <div className="stake-summary-actions">
        {info.data?.stakedNodeId != null && <ClaimRewards accountId={id} pendingReward={info.data.pendingReward} appearance="button" />}
        <Button variant="outline" className="stake-change" onClick={changeNode}>Change node</Button>
        </div>
        {info.data && info.data.stakedNodeId == null && recommended && !noHbar && (
          <Button className="mt-4 w-full" onClick={() => setPick(recommended)}>
            Stake with recommended ({nodeName(recommended)})
          </Button>
        )}
        <p className="stake-note tnum">
          {info.data?.stakePeriodStart && <>Since {fmtTs(info.data.stakePeriodStart).replace(" 00:00:00 UTC", "")} · </>}
          Your HBAR never leaves your account. Rewards arrive with your next transaction each day.
        </p>
      </section>
      <div className="stake-benefits">
        <div><LockKeyhole size={15} /><span><strong>Never locked</strong><small>HBAR stays in your account</small></span></div>
        <div><CalendarCheck size={15} /><span><strong>Accrues daily</strong><small>Paid with your next transaction</small></span></div>
        <div><ArrowLeftRight size={15} /><span><strong>Switch anytime</strong><small>No unbonding period</small></span></div>
      </div>
      </div>
      <div ref={picker} className="stake-picker">
      {pick ? (
        <><Button variant="ghost" className="mb-2" onClick={() => setPick(null)}><ArrowLeft size={15} /> All nodes</Button>
        <Redelegate accountId={id} node={pick} balanceTinybar={info.data?.balance} usdRate={rate.data} hasKey={hasKey} wallet={wallet} noHbar={noHbar} onClose={() => setPick(null)} />
        </>
      ) : (
        <>
          <div className="stake-picker-heading"><h2>Choose a staking node</h2><label className="stake-search"><Search size={14} /><input ref={nodeSearch} aria-label="Search staking nodes" placeholder={`Search ${nodes.data?.length ?? ""} nodes`} value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
          <div className="stake-filters" aria-label="Filter staking nodes">
            {([{ value: "all", label: "All" }, { value: "capacity", label: "Has capacity" }, { value: "commission", label: "0% commission" }] as const).map((item) => <Button key={item.value} variant="ghost" aria-pressed={filter === item.value} className={`stake-filter ${filter === item.value ? "is-active" : ""}`} onClick={() => setFilter(item.value)}>{item.label}</Button>)}
          </div>
          <div className="stake-table-labels"><span>Node</span><span>Commission</span><span>Stake capacity</span><span>Est. APR</span></div>
          <div className="stake-list">
            {nodes.isLoading && <p className="p-4 text-sm text-muted-foreground">Reading nodes…</p>}
            {nodes.isError && <p className="p-4 text-sm text-destructive">Hedera unreachable</p>}
            {!nodes.isLoading && !nodes.isError && visibleNodes.length === 0 && <p className="p-4 text-sm text-muted-foreground">No nodes match your search.</p>}
            {visibleNodes.map((n) => {
              const mine = n.node_id === info.data?.stakedNodeId;
              const isRec = n.node_id === recommended?.node_id;
              const details = describeNode(n);
              return (
                <Button key={n.node_id} disabled={mine} onClick={() => setPick(n)}
                  aria-label={`${nodeName(n)}, node ${n.node_id}${mine ? ", current node" : ""}`}
                  className={`stake-node-row ${mine ? "is-current" : ""} ${isRec ? "is-recommended" : ""}`} variant="ghost">
                  <span className="stake-node-identity"><NodeLogo description={n.description} size={23} />
                  <span className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="whitespace-normal font-medium leading-tight">{nodeName(n)}</span>
                      {isRec && (
                        <span className="stake-recommended-tag">
                          Recommended
                        </span>
                      )}
                    </div>
                    <span className="mt-1 block text-[10px] text-muted-foreground tnum">Node {n.node_id}{mine ? " · Current" : ""}</span>
                  </span></span>
                  <span className="stake-commission tnum">0%</span>
                  <span className="stake-capacity"><span className="stake-capacity-track"><span className={details.isFull ? "is-full" : ""} style={{ width: `${fill(n)}%` }} /></span><span className={details.isFull ? "text-destructive" : "text-muted-foreground"}>{details.isFull ? "At max" : fill(n) < 1 ? "<1%" : `${fill(n).toFixed(0)}%`}</span></span>
                  <span className="stake-node-apr tnum">{apr(n)}</span>
                </Button>
              );
            })}
          </div>
        </>
      )}
      </div>
      </div>
      <Label><span className="mt-8 block">Reward history</span></Label>
      <div className="panel divide-y">
        {rewards.data?.length === 0 && <p className="p-4 text-sm text-muted-foreground">No rewards paid yet.</p>}
        {rewards.data?.map((r) => (
          <a key={r.timestamp} href={`${HASHSCAN}/transaction/${r.timestamp}`} target="_blank" rel="noreferrer"
            className="flex justify-between px-4 py-3 text-sm">
            <span className="text-muted-foreground tnum">{fmtTs(r.timestamp)}</span>
            <span className="text-flare tnum">+{hbar(r.amount)}</span>
          </a>
        ))}
      </div>
    </Shell>
  );
}

function Redelegate({ accountId, node, balanceTinybar, usdRate, hasKey, wallet, noHbar, onClose }: { accountId: string; node: Node; balanceTinybar: number | undefined; usdRate: number | undefined; hasKey: boolean; wallet: string | null; noHbar: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [pass, setPass] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "err">("idle");
  const [err, setErr] = useState("");
  const [result, setResult] = useState<{ txId: string; ts: string | null } | null>(null);

  const [bio, setBio] = useState(false);
  useEffect(() => { import("@/lib/biometric").then((b) => setBio(b.bioEnrolled())); }, []);
  const go = async (useBio = false) => {
    setState("busy"); setErr("");
    try {
      const p = useBio ? await (await import("@/lib/biometric")).bioPassphrase() : pass;
      const txId = await redelegate(accountId, node.node_id, p);
      const c = await waitForConsensus(txId);
      setResult({ txId, ts: c?.consensus_timestamp ?? null });
      setState("done");
      qc.invalidateQueries({ queryKey: ["stake", accountId] });
      qc.invalidateQueries({ queryKey: ["rewards", accountId] });
      import("@/lib/guard").then((g) => g.audit({ action: "stake", detail: `Moved stake to node ${node.node_id}`, ok: true, txId }));
    } catch (e) {
      setErr((e as Error).message); setState("err");
    }
  };

  if (state === "done" && result)
    return (
      <Panel className="mt-6">
        <SealRing>
          <p className="font-semibold text-success">Now staking to {nodeName(node)}</p>
          {result.ts && <p className="mt-2 text-sm tnum">{fmtTs(result.ts)}</p>}
          <a className="mt-1 block break-all text-xs text-signal" target="_blank" rel="noreferrer"
            href={`${HASHSCAN}/transaction/${result.ts ?? ""}`}>{result.txId}</a>
          <p className="mt-3 text-sm font-medium">Sealed on Hedera</p>
          <button className="btn-ghost mt-4" onClick={onClose}>Done</button>
        </SealRing>
      </Panel>
    );

  return (
    <Panel className="mt-6">
      <Label>Change staking node</Label>
      <p className="flex items-center gap-4 text-lg font-semibold"><NodeLogo description={node.description} size={56} /><span className="min-w-0 break-words">{nodeName(node)}</span></p>
      <p className="text-xs text-muted-foreground tnum">
        Node {node.node_id} · ~{apr(node)} yearly · {describeNode(node).commissionLabel} · {describeNode(node).uptimeLabel}
      </p>
      {balanceTinybar != null && balanceTinybar > 0 && (
        <p className="mt-2 text-xs text-foreground tnum">
          Est. yearly reward: ~{fmtAmount(estimateAnnualRewardHbar(balanceTinybar, node), { maximumFractionDigits: 2 })} ℏ
          {usdRate ? ` (≈ ${fmtUsd(estimateAnnualRewardHbar(balanceTinybar, node) * usdRate)} / yr)` : ""}
        </p>
      )}
      <StakeFill n={node} />
      {fill(node) >= 99.5 && <p className="mt-2 text-xs text-destructive">This node is at its max stake. Stake above the max earns no extra rewards.</p>}
      <div className="mt-4 space-y-1 rounded-md bg-graphite p-3 text-xs text-muted-foreground">
        <p>Max fee: {MAX_FEE_HBAR} ℏ (typical cost is under 0.001 ℏ)</p>
        <p>Public: your account id and the node you stake to.</p>
        <p>Your HBAR does not move. Pending rewards are paid out with this change.</p>
      </div>
      {noHbar ? (
        <div className="mt-4">
          <EmptyBalancePrompt
            compact
            title="Add HBAR before choosing a node"
            description="Setting your staking node costs a tiny network fee (under 0.001 ℏ). Buy HBAR first."
          />
        </div>
      ) : wallet ? (
        <button className="btn mt-4 w-full" disabled={state === "busy"} onClick={() => go(false)}>
          {state === "busy" ? `Approve in ${wallet}…` : `Update staking node with ${wallet}`}
        </button>
      ) : hasKey ? (
        <>
          {bio && <button className="btn mt-4 w-full" disabled={state === "busy"} onClick={() => go(true)}>Update stake with Face ID / fingerprint</button>}
          <input type="password" className="field mt-4" placeholder="Device passphrase" value={pass} onChange={(e) => setPass(e.target.value)} />
          <button className="btn mt-3 w-full" disabled={!pass || state === "busy"} onClick={() => go(false)}>
            {state === "busy" ? "Confirming on Hedera…" : "Update staking node"}
          </button>
        </>
      ) : (
        <p className="mt-4 text-sm">
          This account is watch-only. <Link to="/wallet" className="text-signal">Add its key</Link> to change staking.
        </p>
      )}
      {state === "err" && <p className="mt-3 text-sm text-destructive">{err}</p>}
      <button className="mt-4 w-full text-xs text-muted-foreground" onClick={onClose}>Cancel</button>
    </Panel>
  );
}

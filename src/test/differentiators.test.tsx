import { describe, expect, it } from "vitest";
import { describeNode, estimateAnnualRewardHbar, pickRecommendedNode, type Node } from "@/lib/staking";
import {
  HEDERA_SCHEDULE_LIMITS,
  computeOnChainDates,
  describeScheduleSummary,
  upcomingReminders,
  type SchedPay,
} from "@/lib/schedules";

const makeNode = (over: Partial<Node>): Node => ({
  node_id: 3,
  description: "Hosted by Google",
  stake: 100_000_000 * 1e8,
  stake_rewarded: 100_000_000 * 1e8,
  max_stake: 450_000_000 * 1e8,
  reward_rate_start: 6849, // ~2.5% APR
  ...over,
});

describe("Phase 6 staking helpers", () => {
  it("estimates annual rewards in HBAR from balance and node reward rate", () => {
    const node = makeNode({ reward_rate_start: 6849 });
    const annual = estimateAnnualRewardHbar(10_000 * 1e8, node);
    expect(annual).toBeCloseTo(250, 0);
  });

  it("picks an open recommended node over a full node", () => {
    const full = makeNode({ node_id: 3, stake: 449_000_000 * 1e8, max_stake: 450_000_000 * 1e8, reward_rate_start: 7000 });
    const open = makeNode({ node_id: 7, stake: 120_000_000 * 1e8, max_stake: 450_000_000 * 1e8, reward_rate_start: 6849 });
    expect(pickRecommendedNode([full, open])?.node_id).toBe(7);
    expect(describeNode(open).commissionLabel).toBe("Commission not provided");
    expect(describeNode(full).isFull).toBe(true);
  });
});

describe("Phase 6 scheduled & recurring payments", () => {
  it("generates clear plain-English recurring summaries with end date or count", () => {
    expect(
      describeScheduleSummary({
        amount: 50,
        freq: "monthly",
        firstDate: new Date("2026-12-15T12:00:00Z"),
        endMode: "until",
        endDate: "2027-12-31",
      }),
    ).toBe("Sends 50 HBAR every month until Dec 2027");

    expect(
      describeScheduleSummary({
        amount: 25,
        freq: "weekly",
        firstDate: new Date("2026-12-15T12:00:00Z"),
        endMode: "count",
        endCount: 8,
      }),
    ).toBe("Sends 25 HBAR every week for 8 payments");
  });

  it("caps on-chain occurrences at Hedera's 60-day window and tracks next batch", () => {
    const now = new Date("2026-12-02T12:00:00Z").getTime();
    const first = new Date("2026-12-10T12:00:00Z");
    const plan = computeOnChainDates(first, "monthly", { endMode: "count", endCount: 12, nowMs: now });
    expect(HEDERA_SCHEDULE_LIMITS.windowDays).toBe(60);
    expect(plan.dates.length).toBe(2); // Dec 10 and Jan 10 fit in 60 days
    expect(plan.nextAfter).not.toBeNull();
    expect(plan.remainingAfter).toBe(10);
  });

  it("identifies pending payments inside their reminder window", () => {
    const now = new Date("2026-12-02T12:00:00Z").getTime();
    const soon: SchedPay = {
      scheduleId: "0.0.100",
      to: "0.0.555",
      amount: 50,
      at: new Date(now + 12 * 3_600_000).toISOString(),
      memo: "Rent",
      txId: "tx1",
      remindHours: 24,
    };
    const far: SchedPay = { ...soon, scheduleId: "0.0.101", at: new Date(now + 96 * 3_600_000).toISOString() };
    const hit = upcomingReminders([soon, far], { "0.0.100": "pending", "0.0.101": "pending" }, now);
    expect(hit.map((p) => p.scheduleId)).toEqual(["0.0.100"]);
  });
});
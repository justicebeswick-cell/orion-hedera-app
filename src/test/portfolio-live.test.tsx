import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PortfolioPerformance } from "@/components/portfolio-performance";

const history = vi.hoisted(() => ({ points: [{ at: Date.now() - 1000, value: 10 }] }));
vi.mock("@/lib/use-portfolio-history", () => ({ usePortfolioHistoryDetails: () => ({ points: history.points, hasChainHistory: false, isLoading: false }) }));
vi.mock("recharts", () => ({ ResponsiveContainer: () => null, Area: () => null, AreaChart: () => null, Tooltip: () => null, XAxis: () => null, YAxis: () => null }));
afterEach(() => { cleanup(); vi.useRealTimers(); history.points = [{ at: Date.now() - 1000, value: 10 }]; });

describe("Live portfolio animation", () => {
  it("pulses upward on a new higher observation and returns to rest", () => {
    vi.useFakeTimers();
    const props = { accountId: "0.0.800", hidden: false, range: "1D" as const, onRangeChange: vi.fn() };
    const view = render(<PortfolioPerformance {...props} />);
    expect(screen.getByRole("img")).toHaveAttribute("data-movement", "rest");
    history.points = [...history.points, { at: Date.now(), value: 11 }];
    view.rerender(<PortfolioPerformance {...props} />);
    expect(screen.getByRole("img")).toHaveAttribute("data-movement", "up");
    act(() => vi.advanceTimersByTime(4500));
    expect(screen.getByRole("img")).toHaveAttribute("data-movement", "rest");
  });
  it("pulses downward on a lower observation without treating a wallet switch as a fall", () => {
    const props = { accountId: "0.0.800", hidden: false, range: "1D" as const, onRangeChange: vi.fn() };
    const view = render(<PortfolioPerformance {...props} />);
    history.points = [...history.points, { at: Date.now(), value: 9 }];
    view.rerender(<PortfolioPerformance {...props} />);
    expect(screen.getByRole("img")).toHaveAttribute("data-movement", "down");
    view.rerender(<PortfolioPerformance {...props} accountId="0.0.98" />);
    expect(screen.getByRole("img")).toHaveAttribute("data-movement", "rest");
  });
});
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const real = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...real,
    Link: ({ children, to, ...props }: { children?: React.ReactNode; to: string }) => <a href={typeof to === "string" ? to : "/"} {...props}>{children}</a>,
  };
});
vi.mock("@/lib/hedera", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/hedera")>();
  return {
    ...real,
    getAccount: async () => ({ tinybar: 10_099_510_540, account: "0.0.123", staked_node_id: null, pending_reward: 0 }),
    hbarUsdLive: async () => 0.045,
  };
});
vi.mock("@/lib/portfolio", () => ({ heldTokens: async () => [], totalInHbar: (value: number) => value }));
vi.mock("@/lib/use-portfolio-history", () => {
  const now = Date.now();
  const points = [
    { at: now - 6 * 86_400_000, value: 4.67 },
    { at: now - 3 * 86_400_000, value: 4.80 },
    { at: now - 86_400_000, value: 4.40 },
    { at: now - 3_600_000, value: 4.56 },
  ];
  return {
    usePortfolioHistoryDetails: () => ({ points, hasChainHistory: true, isLoading: false }),
    savePortfolioObservation: () => points,
  };
});

import { Route } from "@/routes/performance";

const Performance = Route.options.component as unknown as () => React.ReactElement;

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(async () => {
  await vi.dynamicImportSettled();
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function openPerformance() {
  localStorage.setItem("aurion.account", "0.0.123");
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ tokens: [] }), { status: 200, headers: { "content-type": "application/json" } }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Performance /></QueryClientProvider>);
  return client;
}

describe("Performance screen", () => {
  it("opens from Home with the past-week chart, profit card, and HBAR asset row", async () => {
    const client = openPerformance();
    expect(await screen.findByRole("heading", { name: "Performance" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Home" })).toHaveAttribute("href", "/");
    expect(screen.getByText(/Past week/)).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "1W" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Profit and loss" })).toBeInTheDocument();
    expect(screen.getByText("Unrealized")).toBeInTheDocument();
    expect(screen.getByText("Realized")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Assets" })).toBeInTheDocument();
    expect(await screen.findByText("HBAR")).toBeInTheDocument();
    expect(screen.getByText("Hedera")).toBeInTheDocument();
    expect(document.querySelector(".hbar-asset-glyph")).not.toBeNull();
    expect(document.querySelector(".performance-hbar-icon")?.querySelector("circle")).toBeNull();
    client.clear();
  });
  it("switches the change line as soon as another timeframe is tapped", async () => {
    const client = openPerformance();
    expect(await screen.findByText(/Past week/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "1D" }));
    expect(screen.getByText(/Past day/)).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "1D" })).toHaveAttribute("aria-selected", "true");
    client.clear();
  });
});

describe("A wallet holder can slide across the portfolio chart to view past prices", () => {
  it("A wallet holder slides a finger across the past-week chart and sees the historical price and time", async () => {
    const client = openPerformance();
    const chart = await screen.findByRole("img", { name: "Portfolio value chart" });
    const frame = chart.closest(".performance-chart");
    if (!(frame instanceof HTMLElement)) throw new Error("Portfolio chart frame did not render");
    frame.getBoundingClientRect = () => ({ left: 0, top: 0, right: 400, bottom: 195, width: 400, height: 195, x: 0, y: 0, toJSON: () => ({}) });
    const slider = screen.getByRole("slider", { name: "Portfolio price viewer" });
    const pointerDown = new MouseEvent("pointerdown", { bubbles: true, clientX: 195, clientY: 80 });
    Object.defineProperties(pointerDown, { pointerId: { value: 1 }, pointerType: { value: "touch" } });
    fireEvent(slider, pointerDown);
    const selection = screen.getByTestId("portfolio-chart-selection");
    expect(selection).toHaveTextContent("$4.80");
    expect(selection).toHaveTextContent(/\d{1,2}:\d{2}/);
    expect(slider).toHaveAttribute("aria-valuetext", expect.stringContaining("$4.80"));
    fireEvent.pointerUp(slider, { pointerId: 1, pointerType: "touch" });
    expect(screen.getByTestId("portfolio-chart-selection")).toBeInTheDocument();
    client.clear();
  });

  it("A wallet holder can move the price marker with arrow keys and clear it with Escape", async () => {
    const client = openPerformance();
    expect(await screen.findByRole("img", { name: "Portfolio value chart" })).toBeInTheDocument();
    const slider = screen.getByRole("slider", { name: "Portfolio price viewer" });
    fireEvent.keyDown(slider, { key: "Home" });
    expect(screen.getByTestId("portfolio-chart-selection")).toHaveTextContent("$4.67");
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(screen.getByTestId("portfolio-chart-selection")).toHaveTextContent("$4.80");
    fireEvent.keyDown(slider, { key: "End" });
    expect(screen.getByTestId("portfolio-chart-selection")).toHaveTextContent("$4.56");
    fireEvent.keyDown(slider, { key: "Escape" });
    expect(screen.queryByTestId("portfolio-chart-selection")).not.toBeInTheDocument();
    client.clear();
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ChartLine, Wallet } from "lucide-react";
import { VaultDeck } from "@/components/vault-deck";
import { HbarMarket } from "@/components/hbar-market";
import { CrossChain } from "@/components/cross-chain";

const carousel = vi.hoisted(() => {
  let selected = 0;
  const listeners = new Set<() => void>();
  const api = {
    selectedScrollSnap: () => selected,
    on: (_event: string, cb: () => void) => listeners.add(cb),
    off: (_event: string, cb: () => void) => listeners.delete(cb),
    scrollTo: (index: number) => { selected = index; listeners.forEach(cb => cb()); },
  };
  return { api, reset: () => { selected = 0; listeners.clear(); } };
});
vi.mock("embla-carousel-react", () => ({ default: (options: { watchDrag: (api: unknown, event: MouseEvent) => boolean }) => [
  (el: HTMLElement | null) => el?.addEventListener("mousedown", event => {
    if (options.watchDrag(carousel.api, event)) carousel.api.scrollTo(1);
  }), carousel.api,
] }));
vi.mock("framer-motion", () => ({ useReducedMotion: () => true }));

afterEach(() => { cleanup(); carousel.reset(); vi.unstubAllGlobals(); });

function openMarket() {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["hbar-market", "1D"], [{ t: 1000, p: 0.05 }, { t: 2000, p: 0.06 }]);
  render(<QueryClientProvider client={client}><VaultDeck pages={[
    { key: "market", label: "Market", icon: ChartLine, content: <HbarMarket /> },
    { key: "assets", label: "Assets", icon: Wallet, content: <p>Account assets</p> },
  ]} /></QueryClientProvider>);
}

describe("Exploring chart price history must not switch Vault tabs", () => {
  it("A wallet holder scrubs the price chart and stays on Market", () => {
    openMarket();
    const chart = document.querySelector(".vault-market-chart svg");
    if (!chart) throw new Error("Price chart did not render");
    fireEvent.mouseDown(chart, { clientX: 100, clientY: 50 });
    fireEvent.pointerMove(chart, { clientX: 200, clientY: 50 });
    expect(screen.getByRole("tab", { name: "Market" })).toHaveAttribute("aria-selected", "true");
  });
  it("A wallet holder starts a swipe outside the chart and can move to Assets", () => {
    openMarket();
    fireEvent.mouseDown(screen.getByText("HBAR / USD"), { clientX: 200, clientY: 50 });
    expect(screen.getByRole("tab", { name: "Assets" })).toHaveAttribute("aria-selected", "true");
  });
});

function openCrossChain() {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  render(<VaultDeck pages={[
    { key: "cross-chain", label: "Cross Chain", icon: ChartLine, content: <><CrossChain active /><button type="button">Review</button><input aria-label="Amount" /></> },
    { key: "assets", label: "Assets", icon: Wallet, content: <p>Account assets</p> },
  ]} />);
}

describe("Every Vault section swipes to the next one", () => {
  it("A wallet holder swipes from the Cross Chain text and moves to the next section", () => {
    openCrossChain();
    fireEvent.mouseDown(screen.getByText("Cross-chain, without the complexity."), { clientX: 200, clientY: 50 });
    expect(screen.getByRole("tab", { name: "Assets" })).toHaveAttribute("aria-selected", "true");
  });
  it("A wallet holder swipes from the edge of the Cross Chain planner and moves to the next section", () => {
    openCrossChain();
    const edge = document.querySelector('[data-swipe-edge][data-side="right"]');
    if (!edge) throw new Error("Planner swipe edge did not render");
    fireEvent.mouseDown(edge, { clientX: 300, clientY: 300 });
    expect(screen.getByRole("tab", { name: "Assets" })).toHaveAttribute("aria-selected", "true");
  });
  it("A wallet holder swipes starting on a button and moves to the next section", () => {
    openCrossChain();
    fireEvent.mouseDown(screen.getByRole("button", { name: "Review" }), { clientX: 200, clientY: 50 });
    expect(screen.getByRole("tab", { name: "Assets" })).toHaveAttribute("aria-selected", "true");
  });
  it("A wallet holder dragging inside a text field stays on the same section", () => {
    openCrossChain();
    fireEvent.mouseDown(screen.getByLabelText("Amount"), { clientX: 200, clientY: 50 });
    expect(screen.getByRole("tab", { name: "Cross Chain" })).toHaveAttribute("aria-selected", "true");
  });
});

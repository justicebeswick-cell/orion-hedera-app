import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GeneralPreferences } from "@/components/general-preferences";
import { GeneralSettings } from "@/components/general-settings";
vi.mock("@/lib/themed-icon", () => ({ applyThemedIcon: () => {} }));

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); delete document.documentElement.dataset["dock"]; });
function size(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
  act(() => window.dispatchEvent(new Event("resize")));
}
function open(width: number, height: number, oldChoice = "auto") {
  size(width, height);
  localStorage.setItem("aurion.general", JSON.stringify({ dock: oldChoice }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  render(<><GeneralPreferences /><nav aria-label="Main" className="app-dock-nav"><a href="/">Home</a></nav><GeneralSettings /></>);
}
describe("The dock automatically moves to the side when a phone unfolds", () => {
  it("A phone owner sees the bottom dock with no position choice", () => {
    open(390, 844, "side");
    expect(document.documentElement).toHaveAttribute("data-dock", "bottom");
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Tab bar" })).not.toBeInTheDocument();
  });
  it("A phone owner rotating a traditional phone keeps the bottom dock", () => {
    open(390, 844); size(844, 390);
    expect(document.documentElement).toHaveAttribute("data-dock", "bottom");
  });
  it("A phone owner unfolding into landscape gets the side dock despite an old Bottom choice", () => {
    open(390, 844, "bottom"); size(1024, 768);
    expect(document.documentElement).toHaveAttribute("data-dock", "side");
  });
  it("A phone owner unfolding into portrait gets the side dock", () => {
    open(390, 844); size(669, 951);
    expect(document.documentElement).toHaveAttribute("data-dock", "side");
  });
  it("A phone owner folding the screen back gets the bottom dock again", () => {
    open(1024, 768); size(390, 844);
    expect(document.documentElement).toHaveAttribute("data-dock", "bottom");
  });
  it("A phone owner unfolding gets a smooth dock transition", () => {
    open(390, 844);
    const animate = vi.fn(() => ({ cancel: vi.fn() }));
    const nav = screen.getByRole("navigation", { name: "Main" });
    Object.defineProperty(nav, "animate", { configurable: true, value: animate });
    vi.spyOn(nav, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 100, bottom: 50, width: 100, height: 50, toJSON: () => ({}) });
    size(1024, 768);
    expect(animate).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ duration: 420 }));
  });
  it("A phone owner preferring reduced motion unfolds without a dock animation", () => {
    open(390, 844);
    const animate = vi.fn();
    Object.defineProperty(screen.getByRole("navigation", { name: "Main" }), "animate", { configurable: true, value: animate });
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: query.includes("reduced-motion"), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
    size(1024, 768);
    expect(document.documentElement).toHaveAttribute("data-dock", "side");
    expect(animate).not.toHaveBeenCalled();
  });
});

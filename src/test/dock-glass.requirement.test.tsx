import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/account", () => ({ useAccount: () => ({ id: "0.0.123" }) }));
vi.mock("@/lib/keystore", () => ({ listSavedAccounts: () => [] }));

import { Shell } from "@/components/aurion";

const elementFromPoint = vi.fn();
Object.defineProperty(document, "elementFromPoint", { configurable: true, value: elementFromPoint });

// The test browser has no pointer events, so finger positions would otherwise be lost.
class TestPointerEvent extends MouseEvent {
  pointerId: number;
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerId = init.pointerId ?? 0; this.pointerType = init.pointerType ?? "touch"; }
}
Object.defineProperty(window, "PointerEvent", { configurable: true, value: TestPointerEvent });

const navigate = vi.fn();
beforeEach(() => elementFromPoint.mockReset());

async function renderHome(mode: "bottom" | "side" = "bottom") {
  document.documentElement.dataset["dock"] = mode;
  const root = createRootRoute({ component: () => <QueryClientProvider client={new QueryClient()}><Shell title="Home"><div>Home content</div></Shell></QueryClientProvider> });
  const router = createRouter({ routeTree: root });
  await router.load();
  render(<RouterProvider router={router} />);
  await screen.findByRole("button", { name: "Orion — open menu" });
  navigate.mockClear();
  vi.spyOn(router, "navigate").mockImplementation(async (options) => { navigate(options.to); });
  return screen.getAllByRole("navigation", { name: "Main" });
}

describe("Both Home docks follow a sliding finger with a glass highlight", () => {
  it("A finger sliding across the bottom dock moves the magnifying glass lens to Vault", async () => {
    const [bottom] = await renderHome();
    expect(bottom).toBeDefined();
    const vault = within(bottom!).getByRole("link", { name: "Vault" });
    const home = within(bottom!).getByRole("link", { name: "Home" });
    fireEvent.pointerDown(home, { pointerId: 1, clientX: 30, clientY: 800 });
    elementFromPoint.mockReturnValue(vault);
    fireEvent.pointerMove(bottom!, { pointerId: 1, clientX: 100, clientY: 800 });
    expect(vault).toHaveAttribute("data-preview", "true");
    expect(bottom!.querySelector("[data-dock-lens='main']")).toHaveAttribute("data-target", "bottom-/vault");
  });

  it("A finger sliding up the side dock moves the same glass lens to Studio", async () => {
    const [side] = await renderHome("side");
    expect(side).toBeDefined();
    const home = within(side!).getByRole("link", { name: "Home" });
    const studio = within(side!).getByRole("link", { name: "Studio" });
    fireEvent.pointerDown(home, { pointerId: 2, clientX: 650, clientY: 800 });
    elementFromPoint.mockReturnValue(studio);
    fireEvent.pointerMove(side!, { pointerId: 2, clientX: 650, clientY: 650 });
    expect(studio).toHaveAttribute("data-preview", "true");
    expect(side!.querySelector("[data-dock-lens='main']")).toHaveAttribute("data-target", "bottom-/studio");
  });

  it("The side dock rests small and grows only while a finger is on it", async () => {
    const [side] = await renderHome("side");
    const home = within(side!).getByRole("link", { name: "Home" });
    expect(side).not.toHaveAttribute("data-engaged");
    elementFromPoint.mockReturnValue(home);
    fireEvent.pointerDown(home, { pointerId: 3, clientX: 650, clientY: 800 });
    expect(side).toHaveAttribute("data-engaged", "true");
    fireEvent.pointerUp(home, { pointerId: 3, clientX: 650, clientY: 800 });
    expect(side).not.toHaveAttribute("data-engaged");
  });

  it("Lifting a finger after gliding along the bottom dock opens the section it ended on", async () => {
    const [bottom] = await renderHome();
    const home = within(bottom!).getByRole("link", { name: "Home" });
    const vault = within(bottom!).getByRole("link", { name: "Vault" });
    fireEvent.pointerDown(home, { pointerId: 4, clientX: 30, clientY: 0 });
    elementFromPoint.mockReturnValue(vault);
    fireEvent.pointerMove(bottom!, { pointerId: 4, clientX: 100, clientY: 0 });
    fireEvent.pointerUp(bottom!, { pointerId: 4, clientX: 100, clientY: 0 });
    expect(navigate).toHaveBeenCalledWith("/vault");
  });

  it("Lifting a finger after gliding up the side dock opens the section it ended on", async () => {
    const [side] = await renderHome("side");
    const home = within(side!).getByRole("link", { name: "Home" });
    const studio = within(side!).getByRole("link", { name: "Studio" });
    fireEvent.pointerDown(home, { pointerId: 5, clientX: 0, clientY: 200 });
    elementFromPoint.mockReturnValue(studio);
    fireEvent.pointerMove(side!, { pointerId: 5, clientX: 0, clientY: 60 });
    fireEvent.pointerUp(side!, { pointerId: 5, clientX: 0, clientY: 60 });
    expect(navigate).toHaveBeenCalledWith("/studio");
  });

  it("A finger that drifts far away from the dock before lifting opens nothing", async () => {
    const [bottom] = await renderHome();
    const home = within(bottom!).getByRole("link", { name: "Home" });
    const vault = within(bottom!).getByRole("link", { name: "Vault" });
    fireEvent.pointerDown(home, { pointerId: 6, clientX: 30, clientY: 0 });
    elementFromPoint.mockReturnValue(vault);
    fireEvent.pointerMove(bottom!, { pointerId: 6, clientX: 100, clientY: 0 });
    fireEvent.pointerUp(bottom!, { pointerId: 6, clientX: 100, clientY: -300 });
    expect(navigate).not.toHaveBeenCalled();
  });
});

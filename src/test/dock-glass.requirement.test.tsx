import { fireEvent, render, screen, within } from "@testing-library/react";
import { createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/account", () => ({ useAccount: () => ({ id: "0.0.123" }) }));
vi.mock("@/lib/keystore", () => ({ listSavedAccounts: () => [] }));

import { Shell } from "@/components/aurion";

const elementFromPoint = vi.fn();
Object.defineProperty(document, "elementFromPoint", { configurable: true, value: elementFromPoint });

beforeEach(() => elementFromPoint.mockReset());

async function renderHome(mode: "bottom" | "side" = "bottom") {
  document.documentElement.dataset["dock"] = mode;
  const root = createRootRoute({ component: () => <Shell title="Home"><div>Home content</div></Shell> });
  const router = createRouter({ routeTree: root });
  await router.load();
  render(<RouterProvider router={router} />);
  await screen.findByRole("button", { name: "Orion — open menu" });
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
    expect(vault.querySelector("[data-dock-lens='main']")).toBeInTheDocument();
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
    expect(studio.querySelector("[data-dock-lens='main']")).toBeInTheDocument();
  });
});

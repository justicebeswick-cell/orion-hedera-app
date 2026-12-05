import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ArrowUpRight, Wallet } from "lucide-react";
import { VaultDeck } from "@/components/vault-deck";

const carousel = vi.hoisted(() => {
  let selected = 0;
  const listeners = new Set<() => void>();
  const api = {
    selectedScrollSnap: () => selected,
    on: (_event: string, cb: () => void) => listeners.add(cb),
    off: (_event: string, cb: () => void) => listeners.delete(cb),
    scrollTo: (index: number) => { selected = index; listeners.forEach((cb) => cb()); },
    scrollPrev: () => api.scrollTo(Math.max(0, selected - 1)),
    scrollNext: () => api.scrollTo(Math.min(1, selected + 1)),
  };
  return { api, reset: () => { selected = 0; listeners.clear(); } };
});
vi.mock("embla-carousel-react", () => ({ default: () => [vi.fn(), carousel.api] }));
vi.mock("framer-motion", () => ({ useReducedMotion: () => true }));

afterEach(() => { cleanup(); carousel.reset(); vi.unstubAllGlobals(); });

function Draft() {
  const [amount, setAmount] = useState("");
  return <input aria-label="Draft amount" value={amount} onChange={(e) => setAmount(e.target.value)} />;
}

describe("Vault navigation", () => {
  it("keeps a payment draft when someone visits Assets and returns to Send", () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    Element.prototype.scrollIntoView = vi.fn();
    render(<VaultDeck pages={[
      { key: "send", label: "Send", icon: ArrowUpRight, content: <Draft /> },
      { key: "assets", label: "Assets", icon: Wallet, content: <p>Account assets</p> },
    ]} />);
    fireEvent.change(screen.getByLabelText("Draft amount"), { target: { value: "12.5" } });
    fireEvent.click(screen.getByRole("tab", { name: "Assets" }));
    expect(screen.getByRole("tab", { name: "Assets" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "Send" }));
    expect(screen.getByLabelText("Draft amount")).toHaveValue("12.5");
  });
});
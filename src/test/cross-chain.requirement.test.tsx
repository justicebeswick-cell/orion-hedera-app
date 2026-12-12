import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CrossChain, CLPROUTER_PLANNER_URL } from "@/components/cross-chain";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("Cross Chain offers a separate CLPR testnet workspace", () => {
  it("A user opens the actual public CLPRRouter planner without leaving Orion", () => {
    render(<CrossChain active />);
    const planner = screen.getByTitle("CLPRRouter public testnet planner");
    expect(planner).toHaveAttribute("src", CLPROUTER_PLANNER_URL);
    expect(planner).toHaveAttribute("src", expect.stringContaining("#planner"));
    expect(screen.getByText("Cross-chain, without the complexity.")).toBeInTheDocument();
    expect(screen.queryByRole("tablist", { name: "Cross Chain tools" })).not.toBeInTheDocument();
    expect(screen.queryByText("Practice your cross-chain journey")).not.toBeInTheDocument();
  });

  it("The planner waits until its Vault section is selected", () => {
    const { rerender } = render(<CrossChain active={false} />);
    expect(screen.queryByTitle("CLPRRouter public testnet planner")).not.toBeInTheDocument();
    rerender(<CrossChain active />);
    expect(screen.getByTitle("CLPRRouter public testnet planner")).toBeInTheDocument();
  });

  it("The planner stays mounted when a user visits another Vault section", () => {
    const { rerender } = render(<CrossChain active />);
    const planner = screen.getByTitle("CLPRRouter public testnet planner");
    fireEvent.load(planner);
    rerender(<CrossChain active={false} />);
    expect(screen.getByTitle("CLPRRouter public testnet planner")).toBe(planner);
    expect(screen.queryByText("Opening CLPRRouter…")).not.toBeInTheDocument();
  });

  it("A user can reload the public planner and see when it has opened", () => {
    render(<CrossChain active />);
    const first = screen.getByTitle("CLPRRouter public testnet planner");
    fireEvent.load(first);
    expect(screen.getByText("CLPRRouter", { selector: ".cross-chain-router-name span" })).toBeInTheDocument();
    expect(screen.queryByText("Opening CLPRRouter…")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reload CLPRRouter" }));
    const second = screen.getByTitle("CLPRRouter public testnet planner");
    expect(second).not.toBe(first);
    expect(screen.getByText("Opening CLPRRouter…")).toBeInTheDocument();
    fireEvent.load(second);
    expect(screen.queryByText("Opening CLPRRouter…")).not.toBeInTheDocument();
  });

  it("A user can open the full public planner as a fallback", () => {
    render(<CrossChain active />);
    const fallback = screen.getByRole("link", { name: "Open full planner" });
    expect(fallback).toHaveAttribute("href", CLPROUTER_PLANNER_URL);
    expect(fallback).toHaveAttribute("target", "_blank");
    expect(fallback).toHaveAttribute("rel", "noopener noreferrer");
  });
});

describe("Cross Chain testing leaves the live wallet unchanged", () => {
  it("The embedded planner is isolated and cannot enable mainnet routing or change the saved wallet", () => {
    localStorage.setItem("aurion.account", "0.0.123");
    render(<CrossChain active />);
    const planner = screen.getByTitle("CLPRRouter public testnet planner");
    const sandbox = planner.getAttribute("sandbox") ?? "";
    expect(sandbox).toContain("allow-scripts");
    expect(sandbox).not.toContain("allow-top-navigation");
    expect(screen.getByText("Testnet only · never route real value")).toBeInTheDocument();
    expect(screen.getByText(/Your mainnet wallet, keys and recovery phrase are not connected/)).toBeInTheDocument();
    expect(screen.getByText("Route planning only. No transaction signing.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mainnet routing disabled" })).toBeDisabled();
    expect(localStorage.getItem("aurion.account")).toBe("0.0.123");
  });

  it("The planner identifies its figures as measured or sample data rather than live prices", () => {
    render(<CrossChain active />);
    expect(screen.getByText(/measured and sample figures/)).toBeInTheDocument();
    expect(screen.getByText(/not live prices or guaranteed settlement quotes/)).toBeInTheDocument();
  });
});

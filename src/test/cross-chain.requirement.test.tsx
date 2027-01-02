import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CrossChain } from "@/components/cross-chain";
afterEach(() => { cleanup(); localStorage.clear(); });
describe("Cross Chain testing leaves the live wallet unchanged", () => {
  it("An owner cannot load the disabled experimental planner", () => {
    localStorage.setItem("aurion.account", "0.0.1001");
    render(<CrossChain active />);
    expect(screen.getByText(/experimental planner is disabled/)).toBeInTheDocument();
    expect(screen.queryByTitle("CLPRRouter public testnet planner")).not.toBeInTheDocument();
    expect(localStorage.getItem("aurion.account")).toBe("0.0.1001");
  });
});

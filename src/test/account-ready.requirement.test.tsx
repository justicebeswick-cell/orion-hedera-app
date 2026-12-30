import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useAccount } from "@/lib/account";

function Probe() {
  const { id, ready } = useAccount();
  return <p>{ready ? (id ?? "none") : "waiting"}</p>;
}

describe("account binding", () => {
  it("reads the saved account on the first client render", () => {
    localStorage.setItem("aurion.account", "0.0.11002161");
    render(<Probe />);
    expect(screen.getByText("0.0.11002161")).toBeInTheDocument();
    localStorage.clear();
  });
});

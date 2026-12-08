import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { exactSwapInput, SwapAmountInput, swapDisplayAmount } from "@/components/swap-amount";
import { toUnits } from "@/lib/swap";

afterEach(() => { cleanup(); localStorage.clear(); });

function Amount() {
  const [value, setValue] = useState("");
  return <><SwapAmountInput value={value} onChange={setValue} density="normal" /><output aria-label="Raw amount">{value}</output></>;
}

describe("Swap amount presentation", () => {
  it("groups typed amounts without changing their decimal value", () => {
    render(<Amount />);
    fireEvent.change(screen.getByRole("textbox", { name: "Swap amount" }), { target: { value: "1234567.89012345" } });
    expect(screen.getByRole("textbox")).toHaveValue("1,234,567.89012345");
    expect(screen.getByLabelText("Raw amount")).toHaveTextContent("1234567.89012345");
  });
  it("accepts a pasted grouped amount as an exact decimal", () => {
    render(<Amount />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "10,000.25" } });
    expect(screen.getByLabelText("Raw amount")).toHaveTextContent("10000.25");
  });
  it("gives both quoted amounts and balances grouped two-decimal figures", () => {
    expect(swapDisplayAmount(123456789012n, 6)).toBe("123,456.79");
    expect(swapDisplayAmount(444000000n, 6)).toBe("444.00");
  });
  it("keeps tiny quoted amounts visible", () => {
    expect(swapDisplayAmount(1n, 8)).toBe("0.00000001");
  });
  it("retains every smallest unit when Max creates a large amount", () => {
    const units = 12345678901234567890n;
    expect(toUnits(exactSwapInput(units, 8), 8)).toBe(units);
  });
});
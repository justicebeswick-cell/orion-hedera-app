import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SwapAmountInput } from "@/components/swap-amount";

function Amount() {
  const [value, setValue] = useState("");
  return <><SwapAmountInput value={value} onChange={setValue} density="normal" /><output aria-label="Exact swap amount">{value}</output></>;
}
afterEach(cleanup);

describe("Swap accepts comma decimals without increasing the amount", () => {
  it("A user types 1 comma 5 and the swap amount stays 1.5", () => {
    render(<Amount />);
    const input = screen.getByRole("textbox", { name: "Swap amount" });
    for (const value of ["1", "1,", "1.5"]) fireEvent.change(input, { target: { value } });
    expect(input).toHaveValue("1.5");
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^1\.5$/);
  });
  it("A user pastes a comma decimal and the exact fraction is retained", () => {
    render(<Amount />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "1,5" } });
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^1\.5$/);
  });
  it("A user types a comma after a grouped amount and keeps the fractional value", () => {
    render(<Amount />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "1234" } });
    fireEvent.change(input, { target: { value: "1,234," } });
    expect(input).toHaveValue("1,234.");
    fireEvent.change(input, { target: { value: "1,234.5" } });
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^1234\.5$/);
  });
});
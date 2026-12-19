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
  it("A user appends a digit to 1,000 and the exact swap amount becomes 10000", () => {
    render(<Amount />);
    const input = screen.getByRole("textbox", { name: "Swap amount" });
    fireEvent.change(input, { target: { value: "1000" } });
    fireEvent.change(input, { target: { value: "1,0000" } });
    expect(input).toHaveValue("10,000");
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^10000$/);
  });
  it("A user deletes the last digit from 1,000 and the exact swap amount becomes 100", () => {
    render(<Amount />);
    const input = screen.getByRole("textbox", { name: "Swap amount" });
    fireEvent.change(input, { target: { value: "1000" } });
    fireEvent.change(input, { target: { value: "1,00" } });
    expect(input).toHaveValue("100");
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^100$/);
  });
  it("A user inserts a digit inside 1,000 and the exact swap amount becomes 12000", () => {
    render(<Amount />);
    const input = screen.getByRole("textbox", { name: "Swap amount" });
    fireEvent.change(input, { target: { value: "1000" } });
    fireEvent.change(input, { target: { value: "1,2000", selectionStart: 3 } });
    expect(input).toHaveValue("12,000");
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^12000$/);
  });
  it("A user appends a digit to 1,000,000 and the exact swap amount becomes 10000000", () => {
    render(<Amount />);
    const input = screen.getByRole("textbox", { name: "Swap amount" });
    fireEvent.change(input, { target: { value: "1000000" } });
    fireEvent.change(input, { target: { value: "1,000,0000" } });
    expect(input).toHaveValue("10,000,000");
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^10000000$/);
  });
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
  it("A user replaces 1,000 by pasting 2,5 and the exact swap amount becomes 2.5", () => {
    render(<Amount />);
    const input = screen.getByRole("textbox", { name: "Swap amount" });
    fireEvent.change(input, { target: { value: "1000" } });
    fireEvent.paste(input);
    fireEvent.change(input, { target: { value: "2,5" } });
    expect(input).toHaveValue("2.5");
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^2\.5$/);
  });
  it("A user replaces 1,000 by pasting 1,5 and the exact swap amount becomes 1.5", () => {
    render(<Amount />);
    const input = screen.getByRole("textbox", { name: "Swap amount" });
    fireEvent.change(input, { target: { value: "1000" } });
    fireEvent.paste(input);
    fireEvent.change(input, { target: { value: "1,5" } });
    expect(input).toHaveValue("1.5");
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^1\.5$/);
  });
  it("A user autofills 2,5 over 1,000 and the exact swap amount becomes 2.5", () => {
    render(<Amount />);
    const input = screen.getByRole("textbox", { name: "Swap amount" });
    fireEvent.change(input, { target: { value: "1000" } });
    fireEvent.input(input, { target: { value: "2,5" }, inputType: "insertReplacementText" });
    expect(input).toHaveValue("2.5");
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^2\.5$/);
  });
  it("A user pastes 2,500 over 1,000 and the exact swap amount stays 2500", () => {
    render(<Amount />);
    const input = screen.getByRole("textbox", { name: "Swap amount" });
    fireEvent.change(input, { target: { value: "1000" } });
    fireEvent.paste(input);
    fireEvent.change(input, { target: { value: "2,500" } });
    expect(input).toHaveValue("2,500");
    expect(screen.getByLabelText("Exact swap amount")).toHaveTextContent(/^2500$/);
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
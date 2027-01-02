import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DeviceCode } from "@/components/device-code";

afterEach(cleanup);
describe("New wallets use a device code of 6, 8 or 12 digits, or an alphanumeric passphrase", () => {
  it("An owner is offered 6, 8 and 12 digits and cannot choose four", () => {
    render(<DeviceCode busy={false} cta="Create wallet" onSubmit={vi.fn()} />);
    for (const name of ["6 digits", "8 digits", "12 digits"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();
    for (const name of ["4 digits", "16 digits", "20 digits"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    for (const label of ["New device code", "Repeat device code"]) fireEvent.change(screen.getByLabelText(label), { target: { value: "4829" } });
    expect(screen.getByRole("button", { name: "Create wallet" })).toBeDisabled();
  });
  it("An owner can create a wallet using a non-guessable six-digit code", () => {
    const submit = vi.fn();
    render(<DeviceCode busy={false} cta="Create wallet" onSubmit={submit} />);
    for (const label of ["New device code", "Repeat device code"]) fireEvent.change(screen.getByLabelText(label), { target: { value: "482917" } });
    fireEvent.click(screen.getByRole("button", { name: "Create wallet" }));
    expect(submit).toHaveBeenCalledWith("482917", false);
  });
  it("An owner can create a wallet using a non-guessable eight-digit code", () => {
    const submit = vi.fn();
    render(<DeviceCode busy={false} cta="Create wallet" onSubmit={submit} />);
    fireEvent.click(screen.getByRole("button", { name: "8 digits" }));
    for (const label of ["New device code", "Repeat device code"]) fireEvent.change(screen.getByLabelText(label), { target: { value: "48291736" } });
    fireEvent.click(screen.getByRole("button", { name: "Create wallet" }));
    expect(submit).toHaveBeenCalledWith("48291736", false);
  });
  it("An owner can create a wallet using a non-guessable twelve-digit code", () => {
    const submit = vi.fn();
    render(<DeviceCode busy={false} cta="Create wallet" onSubmit={submit} />);
    fireEvent.click(screen.getByRole("button", { name: "12 digits" }));
    for (const label of ["New device code", "Repeat device code"]) fireEvent.change(screen.getByLabelText(label), { target: { value: "482917365028" } });
    fireEvent.click(screen.getByRole("button", { name: "Create wallet" }));
    expect(submit).toHaveBeenCalledWith("482917365028", false);
  });
  it("An owner can create a wallet using an alphanumeric passphrase", () => {
    const submit = vi.fn();
    render(<DeviceCode busy={false} cta="Create wallet" onSubmit={submit} />);
    fireEvent.click(screen.getByRole("button", { name: "Use an alphanumeric passphrase" }));
    for (const label of ["New device code", "Repeat device code"]) fireEvent.change(screen.getByLabelText(label), { target: { value: "Purple-Tiger-42" } });
    fireEvent.click(screen.getByRole("button", { name: "Create wallet" }));
    expect(submit).toHaveBeenCalledWith("Purple-Tiger-42", false);
  });
  it("An owner cannot create a wallet using repeated digits", () => {
    render(<DeviceCode busy={false} cta="Create wallet" onSubmit={vi.fn()} />);
    for (const label of ["New device code", "Repeat device code"]) fireEvent.change(screen.getByLabelText(label), { target: { value: "11111111" } });
    expect(screen.getByRole("button", { name: "Create wallet" })).toBeDisabled();
  });
});

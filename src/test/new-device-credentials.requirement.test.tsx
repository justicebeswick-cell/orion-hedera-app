import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DeviceCode } from "@/components/device-code";

afterEach(cleanup);
describe("New wallets require a strong code of at least twelve digits or an alphanumeric passphrase", () => {
  it("An owner cannot choose four or six digits when creating a wallet", () => {
    render(<DeviceCode busy={false} cta="Create wallet" onSubmit={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "4 digits" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "6 digits" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("New device code"), { target: { value: "482917" } });
    fireEvent.change(screen.getByLabelText("Repeat device code"), { target: { value: "482917" } });
    expect(screen.getByRole("button", { name: "Create wallet" })).toBeDisabled();
  });
  it("An owner can create a wallet using a non-guessable twelve-digit code", () => {
    const submit = vi.fn();
    render(<DeviceCode busy={false} cta="Create wallet" onSubmit={submit} />);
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

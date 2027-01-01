import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { HowKeysWork } from "@/components/how-keys-work";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

describe("Orion explains in the app that it never holds keys or HBAR", () => {
  it("A wallet owner who opens How your keys work reads that keys stay on the device and Orion never holds HBAR", () => {
    render(<HowKeysWork />);
    fireEvent.click(screen.getByRole("button", { name: /How your keys work/ }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Your keys stay on this device");
    expect(dialog).toHaveTextContent("Orion's servers never receive them");
    expect(dialog).toHaveTextContent("Orion never holds your HBAR");
    expect(dialog).toHaveTextContent("Orion cannot reset your code or restore a wallet for you");
  });
});

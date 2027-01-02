import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" }, registerPlugin: () => ({}) }));
import { DeviceCode } from "@/components/device-code";
import { bioAvailable, bioEnrolled } from "@/lib/biometric";
afterEach(cleanup);
describe("Android owners use their device code when secure biometrics are unavailable", () => {
  it("An Android owner is not offered unsupported biometric enrollment", async () => {
    render(<DeviceCode busy={false} cta="Save wallet" onSubmit={vi.fn()} />);
    expect(screen.queryByRole("checkbox", { name: /biometrics/i })).not.toBeInTheDocument();
    expect(await bioAvailable()).toBe(false); expect(bioEnrolled()).toBe(false);
    expect(screen.getByLabelText("New device code")).toBeInTheDocument();
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ enrolled: true, bio: vi.fn(), unlock: vi.fn(), marked: vi.fn() }));
vi.mock("@/lib/biometric", () => ({ bioEnrolled: () => mock.enrolled, bioPassphrase: mock.bio }));
vi.mock("@/lib/keystore", () => ({ readKeystoreMeta: () => ({ codeLength: 8 }), unlockKeystore: mock.unlock }));
vi.mock("@/lib/lock", () => ({ markUnlocked: mock.marked }));

import { LockScreen } from "@/components/lock-screen";

beforeEach(() => {
  mock.enrolled = true;
  mock.bio.mockReset().mockResolvedValue("48291736");
  mock.unlock.mockReset().mockResolvedValue("key");
  mock.marked.mockReset();
});

describe("Opening a locked wallet asks for Face ID or fingerprint first", () => {
  it("A wallet owner with biometrics on is asked for them at once, without tapping the fingerprint key", async () => {
    const onUnlock = vi.fn();
    render(<LockScreen onUnlock={onUnlock} />);
    await waitFor(() => expect(mock.bio).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onUnlock).toHaveBeenCalledTimes(1));
    expect(mock.unlock).toHaveBeenCalledWith("48291736");
  });

  it("A wallet owner without biometrics set up sees the code keypad and no biometric prompt", async () => {
    mock.enrolled = false;
    render(<LockScreen onUnlock={vi.fn()} />);
    expect(await screen.findByText("Enter your device code")).toBeInTheDocument();
    expect(mock.bio).not.toHaveBeenCalled();
  });

  it("A wallet owner who dismisses the automatic prompt can still type the code, with no error shown", async () => {
    mock.bio.mockRejectedValue(new Error("Biometric check cancelled"));
    const onUnlock = vi.fn();
    render(<LockScreen onUnlock={onUnlock} />);
    await waitFor(() => expect(mock.bio).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Enter your device code")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onUnlock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Unlock with biometrics" })).toBeEnabled();
    expect(mock.bio).toHaveBeenCalledTimes(1);
  });
});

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

  it("A wallet owner is asked only once the opening animation has left the screen", async () => {
    const splash = document.createElement("div");
    splash.className = "launch-screen";
    document.body.appendChild(splash);
    const onUnlock = vi.fn();
    render(<LockScreen onUnlock={onUnlock} />);
    await screen.findByText("Enter your device code");
    await new Promise((done) => setTimeout(done, 300));
    expect(mock.bio).not.toHaveBeenCalled();
    splash.remove();
    await waitFor(() => expect(mock.bio).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onUnlock).toHaveBeenCalledTimes(1));
  });

  it("A wallet owner whose automatic prompt is closed by the phone sees no error and can tap the fingerprint key", async () => {
    mock.bio.mockRejectedValue(new Error("Face ID or Touch ID was interrupted. Tap the fingerprint key to try again."));
    render(<LockScreen onUnlock={vi.fn()} />);
    await waitFor(() => expect(mock.bio).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Enter your device code")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Unlock with biometrics" })).toBeEnabled();
  });

  it("A wallet owner whose phone has locked Face ID after too many tries is told why", async () => {
    mock.bio.mockRejectedValue(new Error("Face ID or Touch ID is locked after too many tries. Lock your iPhone, unlock it with its passcode, then try again."));
    render(<LockScreen onUnlock={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("locked after too many tries");
    expect(screen.getByRole("button", { name: "Unlock with biometrics" })).toBeEnabled();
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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LaunchScreen } from "@/components/launch-screen";
import animation from "@/assets/orion-splash-v72.mp4.asset.json";
import logo from "@/assets/orion-logo-v72.png.asset.json";
import { runLaunchTimeline } from "@/lib/launch";
import { LAUNCH_VISIBLE_HOLD_MS } from "@/lib/launch-timing";

vi.mock("@/lib/launch", () => ({ prepareLaunchAssets: vi.fn(async () => {}), runLaunchTimeline: vi.fn(() => () => {}) }));

describe("Orion opens with the exact supplied logo animation", () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

  it("A visitor sees the original video without a recreated animation and gets the full six-second playback", async () => {
    render(<LaunchScreen />);
    const video = screen.getByLabelText("Orion logo animation");
    expect(video).toHaveAttribute("src", animation.url);
    expect(video).toHaveAttribute("poster", logo.url);
    await waitFor(() => expect(video).toBeInTheDocument());
    fireEvent.canPlay(video);
    await waitFor(() => expect(runLaunchTimeline).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), false, LAUNCH_VISIBLE_HOLD_MS));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
  });

  it("A visitor who prefers reduced motion sees the exact still logo instead of moving video", async () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    render(<LaunchScreen />);
    await waitFor(() => expect(screen.getByRole("img", { name: "Orion logo" })).toHaveAttribute("src", logo.url));
    expect(screen.queryByLabelText("Orion logo animation")).not.toBeInTheDocument();
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it("A visitor switching away pauses the video and returning resumes it", async () => {
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    render(<LaunchScreen />);
    await waitFor(() => expect(screen.getByLabelText("Orion logo animation")).toBeInTheDocument());
    fireEvent.canPlay(screen.getByLabelText("Orion logo animation"));
    await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalled());
    visibility.mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    vi.mocked(HTMLMediaElement.prototype.play).mockClear();
    visibility.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
  });
});

describe("The splash screen finishes a little sooner than the original six seconds", () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

  it("The opening animation plays faster than its original speed and holds for the matching shorter time", async () => {
    render(<LaunchScreen />);
    const video = screen.getByLabelText("Orion logo animation") as HTMLVideoElement;
    await waitFor(() => expect(video).toBeInTheDocument());
    fireEvent.canPlay(video);
    await waitFor(() => expect(runLaunchTimeline).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), false, LAUNCH_VISIBLE_HOLD_MS));
    expect(video.playbackRate).toBeGreaterThan(1);
    expect(LAUNCH_VISIBLE_HOLD_MS).toBeLessThan(6042);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { LaunchScreen } from "@/components/launch-screen";
import { WalletStorageGate } from "@/components/wallet-storage-gate";
import { runLaunchTimeline } from "@/lib/launch";
import { LAUNCH_FADE_MS, LAUNCH_PLAYBACK_RATE, LAUNCH_PLAY_MS, LAUNCH_POSTER_SRC, LAUNCH_SOURCE_MS, LAUNCH_STILL_SRC, LAUNCH_TARGET_MS, LAUNCH_VIDEO_SRC, LAUNCH_VISIBLE_HOLD_MS } from "@/lib/launch-timing";

vi.mock("@/lib/launch", () => ({ prepareLaunchAssets: vi.fn(async () => {}), hideNativeSplash: vi.fn(async () => {}), runLaunchTimeline: vi.fn(() => () => {}) }));

describe("Orion opens with the exact supplied logo animation", () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

  it("A visitor sees the original video without a recreated animation and gets the whole animation rather than a truncated one", async () => {
    render(<LaunchScreen />);
    const video = screen.getByLabelText("Orion logo animation");
    expect(video.querySelector("source[type='video/mp4']")).toHaveAttribute("src", LAUNCH_VIDEO_SRC);
    expect(video).toHaveAttribute("poster", LAUNCH_POSTER_SRC);
    await waitFor(() => expect(video).toBeInTheDocument());
    fireEvent.canPlay(video);
    await waitFor(() => expect(runLaunchTimeline).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), false, LAUNCH_VISIBLE_HOLD_MS));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
  });

  it("A visitor who prefers reduced motion sees the exact still logo instead of moving video", async () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    render(<LaunchScreen />);
    await waitFor(() => expect(screen.getByRole("img", { name: "Orion logo" })).toHaveAttribute("src", LAUNCH_STILL_SRC));
    expect(screen.queryByLabelText("Orion logo animation")).not.toBeInTheDocument();
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it("A visitor starts muted inline playback immediately without waiting for canplay", async () => {
    render(<LaunchScreen />);
    const video = screen.getByLabelText("Orion logo animation") as HTMLVideoElement;
    expect(video).toHaveAttribute("autoplay");
    expect(video.muted).toBe(true);
    expect(video.playsInline).toBe(true);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("img", { name: "Orion logo" })).not.toBeInTheDocument());
  });

  it("A visitor sees the moving video when playback starts before the browser delivers a playing event", async () => {
    render(<LaunchScreen />);
    await waitFor(() => expect(screen.queryByRole("img", { name: "Orion logo" })).not.toBeInTheDocument());
    expect(screen.getByLabelText("Orion logo animation")).toBeInTheDocument();
  });

  it("A visitor whose browser rejects the first playback attempt gets another attempt when the video loads", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new Error("Playback blocked"));
    render(<LaunchScreen />);
    await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce());
    await Promise.resolve();
    fireEvent.loadedData(screen.getByLabelText("Orion logo animation"));
    await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2));
    fireEvent.playing(screen.getByLabelText("Orion logo animation"));
    expect(screen.queryByRole("img", { name: "Orion logo" })).not.toBeInTheDocument();
  });

  it("A visitor with less than half a second left still gets normal-speed playback instead of a skipped animation", async () => {
    vi.stubGlobal("performance", { now: () => 3000, getEntriesByType: () => [{ name: "first-contentful-paint", startTime: 100 }] });
    render(<LaunchScreen />);
    const video = screen.getByLabelText("Orion logo animation") as HTMLVideoElement;
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
    expect(video.playbackRate).toBe(1);
    await waitFor(() => expect(screen.queryByRole("img", { name: "Orion logo" })).not.toBeInTheDocument());
  });

  it("A visitor switching away pauses the video and returning resumes it", async () => {
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    render(<LaunchScreen />);
    await waitFor(() => expect(screen.getByLabelText("Orion logo animation")).toBeInTheDocument());
    fireEvent.canPlay(screen.getByLabelText("Orion logo animation"));
    await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalled());
    await Promise.resolve();
    visibility.mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    vi.mocked(HTMLMediaElement.prototype.play).mockClear();
    visibility.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
  });
});

describe("The splash shows the logo immediately and finishes in about 3.2 seconds", () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

  it("A visitor gets the retimed animation and fade lasting about 3.2 seconds", () => {
    expect(LAUNCH_VISIBLE_HOLD_MS + LAUNCH_FADE_MS).toBe(LAUNCH_PLAY_MS);
    expect(LAUNCH_PLAY_MS).toBe(3200);
    expect(LAUNCH_TARGET_MS).toBe(3200);
    expect(LAUNCH_SOURCE_MS).toBe(3200);
    expect(LAUNCH_VISIBLE_HOLD_MS).toBe(2600);
    expect(LAUNCH_PLAYBACK_RATE).toBe(1);
  });

  it("A visitor sees the logo while the video is still loading without an extra startup wait", async () => {
    render(<LaunchScreen />);
    expect(screen.getByRole("status", { name: "Opening Orion" })).toHaveClass("launch-ready");
    expect(screen.getByRole("img", { name: "Orion logo" })).toHaveAttribute("src", LAUNCH_POSTER_SRC);
    expect(runLaunchTimeline).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), false, LAUNCH_VISIBLE_HOLD_MS);
    await waitFor(() => expect(screen.queryByRole("img", { name: "Orion logo" })).not.toBeInTheDocument());
  });

  it("A visitor keeps seeing the still logo until video playback actually begins", async () => {
    render(<LaunchScreen />);
    const video = screen.getByLabelText("Orion logo animation");
    fireEvent.canPlay(video);
    expect(screen.getByRole("img", { name: "Orion logo" })).toBeInTheDocument();
    fireEvent.playing(video);
    expect(screen.queryByRole("img", { name: "Orion logo" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("img", { name: "Orion logo" })).not.toBeInTheDocument());
  });

  it("A visitor sees the splash stay in place throughout its exit and leave only when the fade completes", async () => {
    let fade = () => {};
    let complete = () => {};
    vi.mocked(runLaunchTimeline).mockImplementation((onFade, onComplete) => {
      fade = onFade;
      complete = onComplete;
      return () => {};
    });
    render(<LaunchScreen />);
    await act(async () => {});
    const splash = screen.getByRole("status", { name: "Opening Orion" });
    act(() => fade());
    expect(splash).toHaveClass("launch-leaving");
    expect(screen.getByRole("status", { name: "Opening Orion" })).toBeInTheDocument();
    act(() => complete());
    expect(screen.queryByRole("status", { name: "Opening Orion" })).not.toBeInTheDocument();
  });

  it("A website visitor receives the splash poster in the page before the app's code has loaded", () => {
    const html = renderToString(<WalletStorageGate><LaunchScreen /></WalletStorageGate>);
    expect(html).toContain("launch-screen");
    expect(html).toContain(LAUNCH_POSTER_SRC);
    expect(html).not.toContain("Opening secure wallet storage");
  });

  it("A visitor whose app takes time to start has that time counted inside the splash limit", async () => {
    vi.stubGlobal("performance", { now: () => 500, getEntriesByType: () => [{ name: "first-contentful-paint", startTime: 100 }] });
    render(<LaunchScreen />);
    expect(screen.getByRole("img", { name: "Orion logo" })).toBeInTheDocument();
    expect(runLaunchTimeline).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), false, LAUNCH_VISIBLE_HOLD_MS - 400);
    const video = screen.getByLabelText("Orion logo animation") as HTMLVideoElement;
    fireEvent.canPlay(video);
    expect(video.playbackRate).toBe(1);
    await waitFor(() => expect(screen.queryByRole("img", { name: "Orion logo" })).not.toBeInTheDocument());
  });

  it("The opening animation plays at normal speed because the file already fits the hold", async () => {
    render(<LaunchScreen />);
    const video = screen.getByLabelText("Orion logo animation") as HTMLVideoElement;
    await waitFor(() => expect(video).toBeInTheDocument());
    fireEvent.canPlay(video);
    await waitFor(() => expect(runLaunchTimeline).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), false, LAUNCH_VISIBLE_HOLD_MS));
    expect(video.playbackRate).toBe(1);
  });
});

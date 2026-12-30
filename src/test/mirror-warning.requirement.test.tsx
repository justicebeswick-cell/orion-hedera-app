import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMirrorWarning } from "@/lib/mirror-warning";

function Probe({ failed, cached }: { failed: boolean; cached: boolean }) {
  const warning = useMirrorWarning(failed, cached, 45_000);
  return <p>{warning ?? "ok"}</p>;
}

afterEach(() => vi.useRealTimers());

describe("Home mirror warning", () => {
  it("stays quiet through a brief failure and then shows the last known balance", () => {
    vi.useFakeTimers();
    const view = render(<Probe failed cached />);
    expect(screen.getByText("ok")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(screen.getByText("ok")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByText("Showing last known balance.")).toBeInTheDocument();
    view.rerender(<Probe failed={false} cached />);
    expect(screen.getByText("ok")).toBeInTheDocument();
  });
});

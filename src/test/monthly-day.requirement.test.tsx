import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
vi.mock("@tanstack/react-router", async (load) => ({ ...await load<typeof import("@tanstack/react-router")>(), Link: ({ children }: { children: ReactNode }) => <span>{children}</span> }));
vi.mock("@/lib/signer", () => ({ armSwitch: vi.fn(), deleteSchedule: vi.fn() }));
vi.mock("@/components/aurion", () => ({ Panel: ({ children }: { children: ReactNode }) => <section>{children}</section>, Label: ({ children }: { children: ReactNode }) => <p>{children}</p>, SignButton: ({ verb }: { verb: string }) => <button>{verb}</button> }));
import { SchedulePanel } from "@/components/schedule-panel";
const series = { id: "s1", to: "0.0.2002", amount: 5, memo: "", freq: "monthly", next: new Date(Date.now() + 86400000).toISOString(), scheduledCount: 1 };
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SchedulePanel id="0.0.1001" tinybar={10000000000} /></QueryClientProvider>);
beforeEach(() => { vi.stubGlobal("fetch", vi.fn(async () => Response.json({ schedules: [] }))); });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

describe("An older monthly payment asks for its payment day before renewing", () => {
  it("An owner cannot schedule the next batch of an older monthly plan until the day is confirmed", async () => {
    localStorage.setItem("aurion.scheduled", JSON.stringify({ pays: [], series: [series] }));
    show();
    expect(await screen.findByRole("button", { name: "Confirm payment day" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Schedule next batch" })).toBeNull();
  });
  it("An owner who confirms day 31 has it saved and can then schedule the next batch", async () => {
    localStorage.setItem("aurion.scheduled", JSON.stringify({ pays: [], series: [series] }));
    show();
    fireEvent.change(await screen.findByLabelText("Day of the month"), { target: { value: "31" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm payment day" }));
    expect(await screen.findByRole("button", { name: "Schedule next batch" })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("aurion.scheduled")!).series[0].monthDay).toBe(31);
  });
  it("A monthly plan that already has its payment day is renewed without being asked again", async () => {
    localStorage.setItem("aurion.scheduled", JSON.stringify({ pays: [], series: [{ ...series, monthDay: 15 }] }));
    show();
    expect(await screen.findByRole("button", { name: "Schedule next batch" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm payment day" })).toBeNull();
  });
});

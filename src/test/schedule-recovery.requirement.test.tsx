import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
const mock = vi.hoisted(() => ({ create: vi.fn(), remove: vi.fn() }));
vi.mock("@tanstack/react-router", async (load) => ({ ...await load<typeof import("@tanstack/react-router")>(), Link: ({ children }: { children: ReactNode }) => <span>{children}</span> }));
vi.mock("@/lib/signer", () => ({ armSwitch: mock.create, deleteSchedule: mock.remove }));
vi.mock("@/lib/account", () => ({ useAccount: () => ({ id: "0.0.1001" }) }));
vi.mock("@/components/aurion", () => ({ Shell: ({ children }: { children: ReactNode }) => <main>{children}</main>, Panel: ({ children }: { children: ReactNode }) => <section>{children}</section>, Label: ({ children }: { children: ReactNode }) => <p>{children}</p>, SignButton: ({ verb, run }: { verb: string; run: (code: string) => Promise<unknown> }) => { const [error, setError] = useState(""); return <><button onClick={() => void run("synthetic-code").catch((e: Error) => setError(e.message))}>{verb}</button>{error && <p role="alert">{error}</p>}</>; } }));
import { Route } from "@/routes/legacy";
import { SchedulePanel } from "@/components/schedule-panel";
const pay = { scheduleId: "0.0.9001", to: "0.0.2002", amount: 5, at: new Date(Date.now() + 86400000).toISOString(), memo: "", txId: "old" };
beforeEach(() => { vi.stubGlobal("fetch", vi.fn(async () => Response.json({ deleted: false, account: "0.0.2002" }))); mock.remove.mockResolvedValue(undefined); mock.create.mockRejectedValue(new Error("Creation rejected")); });
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); vi.unstubAllGlobals(); });
function legacy() { localStorage.setItem("aurion.legacy", JSON.stringify({ scheduleId: pay.scheduleId, heir: pay.to, amount: pay.amount, expiry: pay.at })); const Page = Route.options.component; if (typeof Page !== "function") throw new Error("Missing page"); render(<Page />); }
describe("Failed schedule replacements show the true state and a recovery step", () => {
  it("An owner retains the old Legacy payment when cancellation fails", async () => {
    mock.remove.mockRejectedValue(new Error("Cancellation rejected")); legacy(); fireEvent.click(await screen.findByRole("button", { name: "Check in — restart 30 days" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Cancellation rejected"); expect(mock.create).not.toHaveBeenCalled(); expect(localStorage.getItem("aurion.legacy")).toContain("0.0.9001");
  });
  it("An owner sees Legacy switched off when cancellation succeeds but replacement fails", async () => {
    legacy(); fireEvent.click(await screen.findByRole("button", { name: "Check in — restart 30 days" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("switch is off"); expect(localStorage.getItem("aurion.legacy")).toBeNull(); expect(screen.getByText("Set it up")).toBeInTheDocument();
  });
  it("An owner sees a recovery step and no stale live payment after a failed edit", async () => {
    localStorage.setItem("aurion.scheduled", JSON.stringify({ pays: [pay], series: [] }));
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SchedulePanel id="0.0.1001" tinybar={10000000000} /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Edit" })); fireEvent.click(screen.getByRole("button", { name: "Save updated payment" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("replacement is not yet confirmed"); await waitFor(() => expect(JSON.parse(localStorage.getItem("aurion.scheduled")!).pays).toHaveLength(0));
  });
});

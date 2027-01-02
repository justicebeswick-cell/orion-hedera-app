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
import { discoverSchedules } from "@/lib/schedules";

// A 5 HBAR payment from 0.0.1001 to 0.0.2002, encoded by the Hedera SDK.
const FIVE_HBAR = "CIDC1y8SAEooCiYKEQoHCAAQABjpBxD/k+vcAxgAChEKBwgAEAAY0g8QgJTr3AMYAA==";
// A real multi-party body with NFT movements: must never be shown as a simple payment.
const MULTI_PARTY = "CIDC1y8SFVJhcmVTd2FwIG9mZmVyICMxMDI3MUqbAQoeCg0KBRi/qIAFEICg+PoFCg0KBRiknZ0FEP+f+PoFEnkKBRir2u8CGhEKBRiipbYEEgUYpJ2dBRjXARoRCgUYoqW2BBIFGKSdnQUYtAkaEQoFGKKltgQSBRiknZ0FGKQNGhEKBRiipbYEEgUYpJ2dBRjgDhoRCgUYoqW2BBIFGKSdnQUY7RMaEQoFGKSdnQUSBRiipbYEGOYI";
const secs = (ms: number) => (ms / 1000).toFixed(9);
const row = (over: Record<string, unknown>) => ({
  schedule_id: "0.0.7001", creator_account_id: "0.0.1001", payer_account_id: "0.0.1001", deleted: false, executed_timestamp: null,
  consensus_timestamp: secs(Date.now() - 3_600_000), expiration_time: secs(Date.now() + 5 * 86_400_000), wait_for_expiry: true,
  memo: "orion:v1 scheduled · rent", transaction_body: FIVE_HBAR, ...over,
});
function hedera(schedules: unknown[], ok = true) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (String(url).includes("/api/v1/schedules?")) return ok ? Response.json({ schedules, links: { next: null } }) : new Response("down", { status: 503 });
    return Response.json({ deleted: false });
  }));
}
const panel = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SchedulePanel id="0.0.1001" tinybar={10_000_000_000} /></QueryClientProvider>);

beforeEach(() => { mock.remove.mockResolvedValue(undefined); });
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe("Scheduled payments made on another device show up here and can be cancelled", () => {
  it("An owner on a new device sees a pending payment found on Hedera and can cancel it", async () => {
    hedera([row({})]);
    panel();
    expect(await screen.findByRole("status")).toHaveTextContent("Found 1 scheduled payment on Hedera");
    expect(await screen.findByText("0.0.2002")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel payment" }));
    await waitFor(() => expect(mock.remove).toHaveBeenCalledWith("0.0.1001", "0.0.7001", "synthetic-code"));
    expect(JSON.parse(localStorage.getItem("aurion.scheduled")!).pays[0]).toMatchObject({ scheduleId: "0.0.7001", to: "0.0.2002", amount: 5, memo: "rent" });
  });

  it("An owner is not shown payments that already ran, were cancelled or belong to another account", async () => {
    hedera([
      row({ schedule_id: "0.0.7002", executed_timestamp: secs(Date.now()) }),
      row({ schedule_id: "0.0.7003", deleted: true }),
      row({ schedule_id: "0.0.7004", creator_account_id: "0.0.666" }),
      row({ schedule_id: "0.0.7005", payer_account_id: "0.0.666" }),
      row({ schedule_id: "0.0.7006", memo: "someone else's schedule" }),
    ]);
    expect(await discoverSchedules("0.0.1001")).toEqual({ found: [], unreadable: 0, complete: true });
  });

  it("An owner is told when a scheduled action is not a simple payment instead of seeing a wrong amount", async () => {
    hedera([row({ schedule_id: "0.0.7007", transaction_body: MULTI_PARTY })]);
    const result = await discoverSchedules("0.0.1001");
    expect(result.found).toEqual([]);
    expect(result.unreadable).toBe(1);
    panel();
    expect(await screen.findByText(/could not be read as a simple HBAR payment/)).toBeInTheDocument();
  });

  it("An owner is warned that the list may be incomplete when Hedera cannot be checked", async () => {
    hedera([], false);
    panel();
    expect(await screen.findByRole("alert")).toHaveTextContent("The list below may be incomplete");
    expect(screen.getByRole("button", { name: "Check Hedera again" })).toBeInTheDocument();
  });

  it("An owner on a new device gets their Legacy switch back and can turn it off", async () => {
    hedera([row({ schedule_id: "0.0.7010", memo: "orion:v1 legacy" })]);
    const Page = Route.options.component;
    if (typeof Page !== "function") throw new Error("Legacy page missing");
    render(<Page />);
    expect(await screen.findByRole("status")).toHaveTextContent("Found your switch on Hedera");
    fireEvent.click(screen.getByRole("button", { name: "Turn off the switch" }));
    await waitFor(() => expect(mock.remove).toHaveBeenCalledWith("0.0.1001", "0.0.7010", "synthetic-code"));
  });
});

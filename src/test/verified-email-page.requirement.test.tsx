import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const KEY = "02" + "a1".repeat(32);
const ENCRYPTED = JSON.stringify({ format: "orion-encrypted-backup", v: 1, publicKey: KEY, salt: "s", iv: "i", ct: "c" });
const cloud = vi.hoisted(() => ({
  email: null as string | null,
  rows: [] as { public_key: string; account_id: string | null; backup: string | null; backup_saved_at: string | null }[],
  otp: vi.fn(async (_request: { email: string; options: { emailRedirectTo: string } }) => ({ error: null })),
}));
vi.mock("@/integrations/supabase/client", () => {
  const session = () => ({ data: { session: cloud.email ? { user: { id: "user-1", email: cloud.email } } : null } });
  return { supabase: {
    auth: { getSession: async () => session(), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signInWithOtp: cloud.otp, signOut: async () => ({ error: null }) },
    from: () => ({
      select: () => ({ order: async () => ({ data: cloud.rows, error: null }) }),
      upsert: async (row: { public_key: string; account_id: string | null; backup?: string; backup_saved_at?: string }) => {
        const previous = cloud.rows.find((r) => r.public_key === row.public_key);
        cloud.rows = [...cloud.rows.filter((r) => r.public_key !== row.public_key), { public_key: row.public_key, account_id: row.account_id, backup: row.backup ?? previous?.backup ?? null, backup_saved_at: row.backup_saved_at ?? previous?.backup_saved_at ?? null }];
        return { error: null };
      },
    }),
  } };
});
vi.mock("@/components/aurion", () => ({ Panel: ({ children }: { children: React.ReactNode }) => <section>{children}</section> }));
vi.mock("@/lib/recovery", () => ({ validateBackupPassphrase: () => null, createEncryptedBackup: async () => ({ json: ENCRYPTED }) }));

const meta = { publicKey: KEY, evm: "0xabc", accountId: "0.0.1001" };
async function show(node: (m: typeof import("@/components/verified-email")) => React.ReactNode) {
  vi.resetModules();
  const m = await import("@/components/verified-email");
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node(m)}</QueryClientProvider>);
}

beforeEach(() => { cloud.email = null; cloud.rows = []; vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => cleanup());

describe("A wallet can be verified with an email and restored from its email backup", () => {
  it("An owner who enters their email is sent a confirmation link and told to check their inbox", async () => {
    await show((m) => <m.VerifiedEmailCard meta={meta} returnPath="/recovery" />);
    fireEvent.change(await screen.findByLabelText("Email address"), { target: { value: "Owner@Example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Email me a confirmation link" }));
    expect(await screen.findByText("Check your inbox")).toBeInTheDocument();
    expect(cloud.otp).toHaveBeenCalledWith(expect.objectContaining({ email: "owner@example.com", options: expect.objectContaining({ emailRedirectTo: `${window.location.origin}/recovery` }) }));
  });

  it("An owner returning from the confirmation link sees their wallet marked Verified", async () => {
    localStorage.setItem("orion.email.pending", KEY);
    cloud.email = "owner@example.com";
    await show((m) => <m.VerifiedEmailCard meta={meta} returnPath="/recovery" />);
    expect(await screen.findByText("Verified")).toBeInTheDocument();
    expect(cloud.rows).toEqual([expect.objectContaining({ public_key: KEY, account_id: "0.0.1001", backup: null })]);
  });

  it("An owner with a verified wallet can save an encrypted backup with their email", async () => {
    cloud.email = "owner@example.com";
    cloud.rows = [{ public_key: KEY, account_id: "0.0.1001", backup: null, backup_saved_at: null }];
    await show((m) => <m.VerifiedEmailCard meta={meta} returnPath="/recovery" />);
    fireEvent.click(await screen.findByRole("button", { name: "Save an encrypted backup" }));
    fireEvent.change(screen.getByLabelText("Device code for email backup"), { target: { value: "device-code" } });
    fireEvent.change(screen.getByLabelText("New passphrase for email backup"), { target: { value: "a long passphrase" } });
    fireEvent.change(screen.getByLabelText("Confirm passphrase for email backup"), { target: { value: "a long passphrase" } });
    fireEvent.click(screen.getByRole("button", { name: "Lock and save backup" }));
    await waitFor(() => expect(cloud.rows[0]?.backup).toBe(ENCRYPTED));
    expect(await screen.findByRole("button", { name: "Replace backup" })).toBeInTheDocument();
  });

  it("An owner on a new phone who confirmed their email can pick their saved backup to restore", async () => {
    cloud.email = "owner@example.com";
    cloud.rows = [{ public_key: KEY, account_id: "0.0.1001", backup: ENCRYPTED, backup_saved_at: "2026-12-30T00:00:00Z" }];
    const onPick = vi.fn();
    await show((m) => <m.EmailRestore onPick={onPick} />);
    fireEvent.click(await screen.findByRole("button", { name: "Restore 0.0.1001" }));
    expect(onPick).toHaveBeenCalledWith(ENCRYPTED);
  });

  it("An owner whose email has no saved backup is pointed to their recovery phrase instead", async () => {
    cloud.email = "owner@example.com";
    cloud.rows = [{ public_key: KEY, account_id: "0.0.1001", backup: null, backup_saved_at: null }];
    await show((m) => <m.EmailRestore onPick={vi.fn()} />);
    expect(await screen.findByText(/No backup is saved with this email/)).toBeInTheDocument();
  });
});

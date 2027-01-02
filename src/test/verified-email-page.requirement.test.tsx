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
vi.mock("@/components/aurion", () => ({ Panel: ({ children }: { children: React.ReactNode }) => <section>{children}</section>, Label: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2> }));
vi.mock("@/lib/recovery", () => ({ validateBackupPassphrase: () => null, createEncryptedBackup: async () => ({ json: ENCRYPTED }), markPhraseVerified: vi.fn() }));
const WORDS = Array.from({ length: 24 }, (_, i) => `word${i + 1}`).join(" ");
const device = vi.hoisted(() => ({ save: vi.fn(async (..._args: unknown[]) => {}), generate: vi.fn() }));
vi.mock("@/lib/keystore", () => ({ generateWallet: device.generate, saveKeystore: device.save }));
vi.mock("@/lib/biometric", () => ({ bioEnroll: vi.fn(), bioRemove: vi.fn() }));
vi.mock("@/components/device-code", () => ({ DeviceCode: ({ cta, onSubmit }: { cta: string; onSubmit: (code: string, biometric: boolean) => void }) => <button onClick={() => onSubmit("48291736", false)}>{cta}</button> }));

const meta = { publicKey: KEY, evm: "0xabc", accountId: "0.0.1001" };
async function show(node: (m: typeof import("@/components/verified-email")) => React.ReactNode) {
  vi.resetModules();
  const m = await import("@/components/verified-email");
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node(m)}</QueryClientProvider>);
}

async function showCreate(onPending: (k: unknown) => void, onRestore?: () => void) {
  vi.resetModules();
  const m = await import("@/components/wallet-create");
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><m.CreateWallet onPending={onPending} startWithEmail {...(onRestore ? { onRestore } : {})} /></QueryClientProvider>);
}

beforeEach(() => { cloud.email = null; cloud.rows = []; vi.clearAllMocks(); device.generate.mockImplementation(async (kind = "ecdsa") => ({ phrase: WORDS, privHex: "synthetic-private", publicKey: KEY, evm: kind === "ecdsa" ? "0xabc" : "", kind })); localStorage.clear(); });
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

  it("A newcomer who enters their email on the setup screen is sent a link that returns to email setup", async () => {
    await showCreate(vi.fn());
    fireEvent.change(await screen.findByLabelText("Email address"), { target: { value: "new@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue with email" }));
    expect(await screen.findByText("Check your inbox")).toBeInTheDocument();
    expect(cloud.otp).toHaveBeenCalledWith(expect.objectContaining({ email: "new@example.com", options: expect.objectContaining({ emailRedirectTo: `${window.location.origin}/wallet?setup=email` }) }));
  });

  it("A newcomer who confirmed their email gets a wallet linked to it, with its recovery words kept on the device and a locked backup saved, without writing the words down first", async () => {
    cloud.email = "new@example.com";
    const onPending = vi.fn();
    await showCreate(onPending);
    fireEvent.click(await screen.findByRole("button", { name: "Create my wallet" }));
    expect(screen.queryByText("word1")).not.toBeInTheDocument();
    fireEvent.change(await screen.findByLabelText("Recovery passphrase"), { target: { value: "a long passphrase" } });
    fireEvent.change(screen.getByLabelText("Confirm recovery passphrase"), { target: { value: "a long passphrase" } });
    fireEvent.click(screen.getByRole("button", { name: "Finish and lock my wallet" }));
    await waitFor(() => expect(onPending).toHaveBeenCalledWith(expect.objectContaining({ publicKey: KEY, accountId: null })));
    expect(device.save).toHaveBeenCalledWith("synthetic-private", "48291736", expect.objectContaining({ publicKey: KEY }), WORDS);
    expect(cloud.rows).toEqual([expect.objectContaining({ public_key: KEY, backup: ENCRYPTED })]);
  });

  it("A newcomer cannot finish email setup until they have chosen a recovery passphrase", async () => {
    cloud.email = "new@example.com";
    await showCreate(vi.fn());
    fireEvent.click(await screen.findByRole("button", { name: "Create my wallet" }));
    expect(await screen.findByLabelText("Recovery passphrase")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Finish and lock my wallet" })).not.toBeInTheDocument();
  });

  it("An owner signing in with an email that already has a saved wallet is offered to bring it back", async () => {
    cloud.email = "owner@example.com";
    cloud.rows = [{ public_key: KEY, account_id: "0.0.1001", backup: ENCRYPTED, backup_saved_at: "2026-12-30T00:00:00Z" }];
    const onRestore = vi.fn();
    await showCreate(vi.fn(), onRestore);
    fireEvent.click(await screen.findByRole("button", { name: "Bring my wallet back" }));
    expect(onRestore).toHaveBeenCalled();
  });
  it("An owner of an existing wallet who has not confirmed an email is asked for one in Accounts", async () => {
    vi.resetModules();
    const m = await import("@/components/email-recovery-link");
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><m.EmailRecoveryLink meta={meta} returnPath="/settings?open=accounts" /></QueryClientProvider>);
    fireEvent.change(await screen.findByLabelText("Email address"), { target: { value: "owner@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Email me a confirmation link" }));
    expect(await screen.findByText("Check your inbox")).toBeInTheDocument();
    expect(cloud.rows).toEqual([]);
  });

  it("An owner who links a confirmed email to an existing wallet gets a recovery copy saved with it", async () => {
    cloud.email = "owner@example.com";
    vi.resetModules();
    const m = await import("@/components/email-recovery-link");
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><m.EmailRecoveryLink meta={meta} returnPath="/settings?open=accounts" /></QueryClientProvider>);
    const link = await screen.findByRole("button", { name: "Link this email" });
    expect(link).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Device code"), { target: { value: "482917" } });
    fireEvent.change(screen.getByLabelText("Recovery passphrase"), { target: { value: "a long passphrase" } });
    fireEvent.change(screen.getByLabelText("Confirm recovery passphrase"), { target: { value: "a long passphrase" } });
    fireEvent.click(link);
    expect(await screen.findByText("Linked")).toBeInTheDocument();
    expect(screen.getByText(/Restore → Email/)).toBeInTheDocument();
    expect(cloud.rows).toEqual([expect.objectContaining({ public_key: KEY, account_id: "0.0.1001", backup: JSON.stringify(JSON.parse(ENCRYPTED)) })]);
  });

  it("An owner whose two recovery passphrases differ cannot link the email", async () => {
    cloud.email = "owner@example.com";
    vi.resetModules();
    const m = await import("@/components/email-recovery-link");
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><m.EmailRecoveryLink meta={meta} returnPath="/settings?open=accounts" /></QueryClientProvider>);
    fireEvent.change(await screen.findByLabelText("Device code"), { target: { value: "482917" } });
    fireEvent.change(screen.getByLabelText("Recovery passphrase"), { target: { value: "a long passphrase" } });
    fireEvent.change(screen.getByLabelText("Confirm recovery passphrase"), { target: { value: "another passphrase" } });
    expect(screen.getByRole("button", { name: "Link this email" })).toBeDisabled();
    expect(cloud.rows).toEqual([]);
  });
});


describe("People can choose ECDSA or Ed25519 when creating a new wallet", () => {
  it("A newcomer creating a wallet by hand can choose Ed25519 before generating the recovery words", async () => {
    await showCreate(vi.fn());
    fireEvent.click(await screen.findByRole("radio", { name: "Ed25519" }));
    expect(screen.getByText(/normal exchange withdrawal cannot activate it/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create wallet" }));
    expect(await screen.findByText("Recovery phrase")).toBeInTheDocument();
    expect(device.generate).toHaveBeenCalledWith("ed25519");
  });
  it("A newcomer with confirmed email saves an Ed25519 wallet without an EVM address", async () => {
    cloud.email = "new@example.com";
    const onPending = vi.fn();
    await showCreate(onPending);
    fireEvent.click(await screen.findByRole("radio", { name: "Ed25519" }));
    fireEvent.click(screen.getByRole("button", { name: "Create my wallet" }));
    fireEvent.change(await screen.findByLabelText("Recovery passphrase"), { target: { value: "a long passphrase" } });
    fireEvent.change(screen.getByLabelText("Confirm recovery passphrase"), { target: { value: "a long passphrase" } });
    fireEvent.click(screen.getByRole("button", { name: "Finish and lock my wallet" }));
    await waitFor(() => expect(onPending).toHaveBeenCalledWith(expect.objectContaining({ kind: "ed25519", evm: "" })));
    expect(device.generate).toHaveBeenCalledWith("ed25519");
    expect(device.save).toHaveBeenCalledWith("synthetic-private", "48291736", expect.objectContaining({ kind: "ed25519", evm: "" }), WORDS);
  });
  it("A newcomer keeps ECDSA as the default and saves its EVM address", async () => {
    cloud.email = "new@example.com";
    const onPending = vi.fn();
    await showCreate(onPending);
    expect(await screen.findByRole("radio", { name: "ECDSA" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: "Create my wallet" }));
    fireEvent.change(await screen.findByLabelText("Recovery passphrase"), { target: { value: "a long passphrase" } });
    fireEvent.change(screen.getByLabelText("Confirm recovery passphrase"), { target: { value: "a long passphrase" } });
    fireEvent.click(screen.getByRole("button", { name: "Finish and lock my wallet" }));
    await waitFor(() => expect(onPending).toHaveBeenCalledWith(expect.objectContaining({ kind: "ecdsa", evm: "0xabc" })));
    expect(device.generate).toHaveBeenCalledWith("ecdsa");
  });
});

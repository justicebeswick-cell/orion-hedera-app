import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
const identity = vi.hoisted(() => ({ signIn: vi.fn(), getUser: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: identity.getUser, onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } } }));
vi.mock("@/integrations/lovable", () => ({ lovable: { auth: { signInWithOAuth: identity.signIn } } }));
import { AiAccess, AiAccessProvider } from "@/components/ai-access";
afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear(); });

describe("Only verified users can use paid Orion AI", () => {
  it("A signed-out visitor sees AI sign-in instead of paid controls and keeps the wallet", async () => {
    identity.getUser.mockResolvedValue({ data: { user: null }, error: null });
    identity.signIn.mockResolvedValue({ error: null });
    localStorage.setItem("aurion.account", "0.0.123");
    render(<AiAccessProvider><AiAccess><button>Generate an image</button></AiAccess></AiAccessProvider>);
    const signIn = await screen.findByRole("button", { name: "Continue with Google" });
    expect(screen.queryByRole("button", { name: "Generate an image" })).not.toBeInTheDocument();
    fireEvent.click(signIn);
    expect(identity.signIn).toHaveBeenCalledWith("google", { redirect_uri: `${window.location.origin}/studio` });
    expect(localStorage.getItem("aurion.account")).toBe("0.0.123");
  });
  it("A verified signed-in user sees paid AI controls", async () => {
    identity.getUser.mockResolvedValue({ data: { user: { is_anonymous: false, email_confirmed_at: "2026-01-01" } }, error: null });
    render(<AiAccessProvider><AiAccess><button>Generate an image</button></AiAccess></AiAccessProvider>);
    expect(await screen.findByRole("button", { name: "Generate an image" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).not.toBeInTheDocument();
  });
});
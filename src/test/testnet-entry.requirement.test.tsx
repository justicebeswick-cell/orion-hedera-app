import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({ options, useSearch: () => ({}) }),
  useNavigate: () => vi.fn(),
  Link: ({ to, children, ...props }: { to: string; children: React.ReactNode }) => <a href={to} {...props}>{children}</a>,
}));
vi.mock("@/components/aurion", () => ({ Shell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>, Panel: ({ children }: { children: React.ReactNode }) => <section>{children}</section>, Label: () => null, BindAccount: () => null }));
vi.mock("@/components/wallet-create", () => ({ CREATE_STEPS: [], CreateWallet: () => <p>Create your wallet</p>, Passphrase: () => null, SetupProgress: () => null }));
vi.mock("@/lib/account", () => ({ useAccount: () => ({ bind: vi.fn() }) }));
vi.mock("@/lib/keystore", () => ({ readKeystoreMeta: () => null }));
vi.mock("@/components/verified-email", () => ({ EmailRestore: () => null, VerifiedEmailCard: () => null }));

import { Route } from "@/routes/wallet";
const Wallet = Route.options.component as () => React.ReactElement;
afterEach(cleanup);

describe("The practice wallet uses only Hedera's test network", () => {
  it("A visitor can open the testnet practice wallet from the bottom of wallet creation", () => {
    render(<Wallet />);
    const link = screen.getByRole("link", { name: "Explore testnet wallet" });
    expect(link).toHaveAttribute("href", "/demo");
    expect(screen.getByText("Create your wallet").compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
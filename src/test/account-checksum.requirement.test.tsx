import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", async (load) => ({ ...await load<typeof import("@tanstack/react-router")>(), Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("@/components/nft-receive", () => ({ NftReceive: () => null }));
vi.mock("@/lib/hedera", async (original) => ({ ...(await original<typeof import("@/lib/hedera")>()), hbarUsdLive: async () => 0.05 }));

import { ReceivePanel } from "@/components/receive-panel";
import { hip15Checksum } from "@/lib/hip15";
import { parseTypedAccountId } from "@/lib/recipient";

const ACCOUNT = "0.0.123456";
const WITH_CHECKSUM = `${ACCOUNT}-${hip15Checksum(ACCOUNT)}`;
const show = () => render(<QueryClientProvider client={new QueryClient()}><ReceivePanel accountId={ACCOUNT} /></QueryClientProvider>);

beforeEach(() => localStorage.clear());

describe("Account numbers can show their checksum when the owner turns it on", () => {
  it("A wallet owner who has not turned it on sees the plain account number on Receive", () => {
    show();
    expect(screen.getByText(ACCOUNT)).toBeInTheDocument();
    expect(screen.queryByText(WITH_CHECKSUM)).toBeNull();
  });

  it("A wallet owner who turns on the checksum sees and copies the account number with it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    show();
    fireEvent.click(screen.getByRole("radio", { name: "With checksum" }));
    expect(await screen.findByText(WITH_CHECKSUM)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy Wallet ID" }));
    expect(writeText).toHaveBeenCalledWith(WITH_CHECKSUM);
  });

  it("A wallet owner who switches back on Receive sees and copies the plain account number again", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    show();
    fireEvent.click(screen.getByRole("radio", { name: "With checksum" }));
    expect(await screen.findByText(WITH_CHECKSUM)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Without checksum" }));
    expect(await screen.findByText(ACCOUNT)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy Wallet ID" }));
    expect(writeText).toHaveBeenCalledWith(ACCOUNT);
  });

  it("A sender who pastes an account number with a wrong checksum is stopped, and a correct one is accepted", () => {
    expect(parseTypedAccountId(`${ACCOUNT}-aaaaa`)).toBeNull();
    expect(parseTypedAccountId(WITH_CHECKSUM)).toBe(ACCOUNT);
    expect(parseTypedAccountId(ACCOUNT)).toBe(ACCOUNT);
  });
});

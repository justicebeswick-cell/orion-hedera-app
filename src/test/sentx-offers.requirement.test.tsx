import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const feed = vi.hoisted(() => ({ rows: [] as import("@/lib/sentx").MarketOffer[], error: null as string | null }));
vi.mock("@/lib/sentx.functions", () => ({ getSentxOffers: vi.fn(async () => ({ offers: [...feed.rows], error: feed.error })) }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(() => "offer-popup"), { dismiss: vi.fn() }) }));
import { toast } from "sonner";
import { AccountOfferAlerts } from "@/components/sentx-offer-alerts";
import { MyOffers } from "@/components/sentx-market";
const offer = (extra = {}) => ({ id: "offer-1", token: "0.0.8001", serial: 7, buyer: "0.0.2002", seller: "0.0.1001", price: 80, listedPrice: 100, at: 1, status: "Active", ...extra });
function show(children: React.ReactNode) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={cache}>{children}</QueryClientProvider>);
  return cache;
}
afterEach(() => { cleanup(); vi.clearAllMocks(); feed.rows = []; feed.error = null; });
describe("Offers on my listings pop up in Orion and appear in My offers", () => {
  it("An owner receives one popup with the HBAR amount when an offer arrives", async () => {
    const cache = show(<AccountOfferAlerts accountId="0.0.1001" />);
    await waitFor(() => expect(cache.getQueryData(["sentx-offers", "account", "0.0.1001"])).toBeDefined());
    feed.rows = [offer()];
    await cache.invalidateQueries({ queryKey: ["sentx-offers"] });
    await waitFor(() => expect(toast).toHaveBeenCalledWith("New offer on your NFT", expect.objectContaining({ description: expect.stringContaining("80 ℏ") })));
    await cache.invalidateQueries({ queryKey: ["sentx-offers"] });
    expect(toast).toHaveBeenCalledTimes(1);
    const options = vi.mocked(toast).mock.calls[0]?.[1];
    act(() => { if (options?.action && typeof options.action === "object" && "onClick" in options.action && typeof options.action.onClick === "function") options.action.onClick({} as React.MouseEvent<HTMLButtonElement>); });
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(await screen.findByText(/Offer of/)).toHaveTextContent("80 ℏ");
  });
  it("An owner gets no incoming popup for outgoing, closed or another wallet’s offers", async () => {
    feed.rows = [offer({ buyer: "0.0.1001", seller: "0.0.2002" }), offer({ id: "closed", status: "Expired" }), offer({ id: "other", seller: "0.0.3003" })];
    const cache = show(<AccountOfferAlerts accountId="0.0.1001" />);
    await waitFor(() => expect(cache.getQueryData(["sentx-offers", "account", "0.0.1001"])).toBeDefined());
    expect(toast).not.toHaveBeenCalled();
  });
  it("An owner sees My offers even before anyone has made an offer", async () => {
    show(<MyOffers accountId="0.0.1001" />);
    expect(await screen.findByText(/No offers yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh offers" })).toBeInTheDocument();
  });
  it("An owner sees a retry message instead of an empty list when SentX fails", async () => {
    feed.error = "Unavailable";
    show(<MyOffers accountId="0.0.1001" />);
    expect(await screen.findByRole("alert", {}, { timeout: 4000 })).toHaveTextContent("Try Refresh offers");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", async (original) => ({ ...await original<typeof import("@tanstack/react-router")>(), useNavigate: () => vi.fn(), Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("@/components/aurion", async () => ({ Shell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>, ShellEmbed: (await import("react")).createContext(false), AurionLogo: () => null, Panel: ({ children }: { children: React.ReactNode }) => <section>{children}</section>, Label: ({ children }: { children: React.ReactNode }) => <p>{children}</p>, SignButton: ({ verb, run, disabled }: { verb: string; disabled?: boolean; run: (pass: string) => Promise<string> }) => <button type="button" disabled={disabled} onClick={() => { void run("made-up-code").catch(() => {}); }}>{verb}</button> }));
const trade = vi.hoisted(() => ({ buyOnKabila: vi.fn(async () => "0.0.1001@1.2"), listOnKabila: vi.fn(async () => "0.0.1001@1.3"), delistOnKabila: vi.fn(async () => "0.0.1001@1.4") }));
vi.mock("@/lib/kabila-trade", () => trade);
vi.mock("@/components/studio-model-picker", () => ({ StudioModelPicker: () => null, ProviderMark: () => null }));
vi.mock("@/components/studio-agents", () => ({ AgentsStudio: () => null }));
vi.mock("@/components/dapp-browser", () => ({ DappBrowser: () => null }));
vi.mock("@/components/contacts", () => ({ RecipientField: () => null }));
vi.mock("@/lib/account", () => ({ useAccount: () => ({ id: "0.0.1001", ready: true, bind: vi.fn() }) }));
vi.mock("@/lib/signer", () => ({ signMode: () => ({ kind: "device" }), createAndMintNft: vi.fn(), createFungibleToken: vi.fn() }));
vi.mock("@/lib/nft-upload.functions", () => ({ confirmNftMedia: vi.fn(), uploadNftMedia: vi.fn() }));
vi.mock("@/lib/nft-upload-client", () => ({ proveNftUpload: vi.fn() }));
import { Route } from "@/routes/studio.index";

const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }));
const metadata = btoa(JSON.stringify({ name: "Synthetic Comet", description: "A made-up collectible", image: "https://media.example/comet.png" }));
const requests: string[] = [];
let ownListing = false;

beforeEach(() => {
  requests.length = 0; ownListing = false; Object.values(trade).forEach((fn) => fn.mockClear());
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
    const url = String(input); requests.push(url);
    if (url.includes("/accounts/0.0.1001/nfts")) return json({ nfts: [{ token_id: "0.0.7001", serial_number: 4, account_id: "0.0.1001", metadata }], links: { next: null } });
    if (url.includes("/market/topcollections/facts")) return json({ success: true, collections: [{ rank: 1, token: "0.0.8001", name: "Synthetic Stars", creator: "Made-up Studio", floor: 267, volume: 46099, sales: 106, owners: 151, supply: 2000, marketplaceUrl: "https://sentx.io/nft-marketplace/synthetic-stars" }, { token: "not-a-token", name: "Broken row" }] });
    if (url.includes("/market/facts")) return json({ success: true, volume24h: 123835, sales24h: 272, collectionsTracked: 4583 });
    if (url.includes("/collection/0.0.8001/facts")) return json({ success: true, token: "0.0.8001", name: "Synthetic Stars", creator: "Made-up Studio", floor: 267, highestOffer: 176, volume24h: 46099, owners: 151, supply: 2000, floor24hAgo: 280, marketplaceUrl: "https://evil.example/phish" });
    if (url.includes("labs.kabila.app") && url.includes("/nft-items?")) return json([
      { tokenId: "0.0.8001", serialNumber: 12, price: 300, currency: "0.0.1062664", sellerId: "0.0.2002", name: "Synthetic Star 12" },
      { tokenId: "0.0.8001", serialNumber: 13, price: 5, currency: "0.0.999", sellerId: "0.0.2002", name: "Other currency star" },
      { tokenId: "0.0.9999", serialNumber: 1, price: 1, currency: "0.0.1062664", sellerId: "0.0.2002", name: "Wrong collection star" },
    ]);
    if (ownListing && url.includes("labs.kabila.app") && url.includes("/0.0.7001/serial-number/4")) return json({ tokenId: "0.0.7001", serialNumber: 4, price: 450, currency: "0.0.1062664", sellerId: "0.0.1001", name: "Synthetic Comet" });
    return Promise.resolve(new Response("{}", { status: 404 }));
  }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

async function openNfts() {
  const Page = Route.options.component;
  if (typeof Page !== "function") throw new Error("Missing Studio page");
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("tab", { name: "NFTs" }));
  return screen.findByRole("tablist", { name: "NFT views" });
}

describe("Studio holds, trades and creates NFTs for the wallet", () => {
  it("An owner opening NFTs in Studio sees the collectible their wallet holds", async () => {
    await openNfts();
    expect(await screen.findByText("Synthetic Comet")).toBeInTheDocument();
    expect(requests.some((url) => url.includes("/accounts/0.0.1001/nfts"))).toBe(true);
  });
  it("An owner opening Market sees live collections with their floor price and no malformed rows", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Market" }));
    const row = await screen.findByRole("button", { name: "View Synthetic Stars" });
    expect(within(row).getByText("267 ℏ")).toBeInTheDocument();
    expect(screen.queryByText("Broken row")).not.toBeInTheDocument();
    expect(await screen.findByText("123,835 ℏ")).toBeInTheDocument();
  });
  it("An owner viewing a market collection can add it to the wallet and is only ever sent to the real marketplace", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Market" }));
    fireEvent.click(await screen.findByRole("button", { name: "View Synthetic Stars" }));
    expect(await screen.findByText("176 ℏ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add collection to wallet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Buy or make an offer on SentX/ })).toHaveAttribute("href", "https://sentx.io/nft-marketplace/collections");
  });
  it("An owner viewing an NFT they hold is offered a way to list it for sale", async () => {
    await openNfts();
    fireEvent.click(await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" }));
    expect(await screen.findByRole("link", { name: /List for sale on SentX/ })).toBeInTheDocument();
  });
  it("An owner buying a listed NFT approves it inside Orion at the price shown, and rows that are not real listings are left out", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Market" }));
    fireEvent.click(await screen.findByRole("button", { name: "View Synthetic Stars" }));
    fireEvent.click(await screen.findByRole("button", { name: "Buy Synthetic Star 12 serial 12 for 300 ℏ" }));
    expect(screen.queryByText("Other currency star")).not.toBeInTheDocument();
    expect(screen.queryByText("Wrong collection star")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Approve purchase for 300 ℏ" }));
    await waitFor(() => expect(trade.buyOnKabila).toHaveBeenCalledWith("0.0.1001", expect.objectContaining({ tokenId: "0.0.8001", serial: 12, price: 300, seller: "0.0.2002" }), "made-up-code"));
  });
  it("An owner lists an NFT they hold for the price they typed without leaving Orion", async () => {
    await openNfts();
    fireEvent.click(await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" }));
    const price = await screen.findByLabelText("Your price in HBAR");
    expect(screen.getByRole("button", { name: "List on Kabila" })).toBeDisabled();
    fireEvent.change(price, { target: { value: "0.5" } });
    expect(screen.getByRole("alert")).toHaveTextContent("at least 1 HBAR");
    fireEvent.change(price, { target: { value: "250" } });
    fireEvent.click(screen.getByRole("button", { name: "List for 250 ℏ" }));
    await waitFor(() => expect(trade.listOnKabila).toHaveBeenCalledWith("0.0.1001", "0.0.7001", 4, "250", "made-up-code"));
  });
  it("An owner whose NFT is already listed sees its price and can remove it from sale", async () => {
    ownListing = true;
    await openNfts();
    fireEvent.click(await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" }));
    expect(await screen.findByText("450 ℏ")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove from sale" }));
    await waitFor(() => expect(trade.delistOnKabila).toHaveBeenCalledWith("0.0.1001", "0.0.7001", 4, "made-up-code"));
  });
  it("An owner opening Create finds the NFT minter inside Studio", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    expect(screen.getByRole("button", { name: "Create collection and mint" })).toBeInTheDocument();
  });
});

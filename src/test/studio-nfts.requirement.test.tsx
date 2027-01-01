import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", async (original) => ({ ...await original<typeof import("@tanstack/react-router")>(), useNavigate: () => vi.fn(), Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("@/components/aurion", async () => ({ Shell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>, ShellEmbed: (await import("react")).createContext(false), AurionLogo: () => null, Panel: ({ children }: { children: React.ReactNode }) => <section>{children}</section>, Label: ({ children }: { children: React.ReactNode }) => <p>{children}</p>, SignButton: ({ verb, run, disabled }: { verb: string; disabled?: boolean; run: (pass: string) => Promise<string> }) => <button type="button" disabled={disabled} onClick={() => { void run("made-up-code").catch(() => {}); }}>{verb}</button> }));
vi.mock("@/components/studio-model-picker", () => ({ StudioModelPicker: () => null, ProviderMark: () => null }));
vi.mock("@/components/dapp-browser", () => ({ DappBrowser: () => null }));
vi.mock("@/components/contacts", () => ({ RecipientField: () => null }));
vi.mock("@/lib/account", () => ({ useAccount: () => ({ id: "0.0.1001", ready: true, bind: vi.fn() }) }));
vi.mock("@/lib/signer", () => ({ signMode: () => ({ kind: "device" }), createAndMintNft: vi.fn(), createFungibleToken: vi.fn() }));
vi.mock("@/lib/nft-upload.functions", () => ({ confirmNftMedia: vi.fn(), uploadNftMedia: vi.fn() }));
vi.mock("@/lib/nft-upload-client", () => ({ proveNftUpload: vi.fn() }));
const rarityRows = vi.hoisted(() => ({ rows: [] as unknown[], failed: false }));
vi.mock("@/lib/nft-rarity.functions", async () => {
  const { rarityFromRow } = await import("@/lib/nft-rarity");
  return { getWalletNftRarities: vi.fn(async () => { if (rarityRows.failed) throw new Error("NFT rarity is unavailable."); return rarityRows.rows.map(rarityFromRow).filter((row) => !!row); }) };
});
const market = vi.hoisted(() => ({ trading: false, listings: [] as unknown[], mine: [] as unknown[], events: [] as unknown[], history: [] as unknown[], state: { listed: false, price: null as number | null, seller: null as string | null }, listed: [] as string[] }));
const browse = vi.hoisted(() => ({ collections: [] as unknown[], nfts: [] as unknown[] }));
vi.mock("@/lib/sentx.functions", () => ({
  getSentxListings: vi.fn(async ({ data }: { data: { seller?: string; token?: string } }) => ({ listings: data.seller ? market.mine : data.token ? [] : market.listings, error: null })),
  getSentxEvents: vi.fn(async ({ data }: { data: { serial?: number } }) => ({ events: data.serial ? market.history : market.events, error: null })),
  getSentxOffers: vi.fn(async () => ({ offers: [], error: null })),
  getSentxCollections: vi.fn(async () => ({ collections: browse.collections, error: null })),
  getSentxCollectionNfts: vi.fn(async ({ data }: { data: { sale?: boolean } }) => ({ nfts: data.sale ? browse.nfts.filter((nft) => (nft as { listed: boolean }).listed) : browse.nfts, total: browse.nfts.length || null, more: false, error: null })),
  getSentxNftState: vi.fn(async () => ({ state: market.state, quote: null, trading: market.trading, error: null })),
  prepareSentxTrade: vi.fn(), confirmSentxTrade: vi.fn(),
}));
vi.mock("@/lib/sentx-trade", () => ({ listOnSentx: vi.fn(async (_account: string, token: string, serial: number, price: string) => { market.listed.push(`${token}/${serial}/${price}`); return "0.0.1001@1.1"; }), buyOnSentx: vi.fn(), unlistOnSentx: vi.fn() }));
import { Route } from "@/routes/studio.index";
const forSale = (over: Record<string, unknown> = {}) => ({ token: "0.0.8001", serial: 7, name: "Synthetic Star 7", collection: "Synthetic Stars", price: 2400, seller: "0.0.2002", listedAt: Date.now() - 120_000, images: ["https://media.example/star7.png"], evm: false,
  rarity: { token: "0.0.8001", serial: 7, rank: 51, supply: 5000, fraction: 0.0102, tier: "legendary", label: "Legendary" }, ...over });

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const metadata = btoa(JSON.stringify({ name: "Synthetic Comet", description: "A made-up collectible", image: "https://media.example/comet.png" }));
const requests: string[] = [];
const starMeta = (n: number) => btoa(JSON.stringify({ name: `Synthetic Star ${n}`, description: "A made-up star", image: `ipfs://bafymadeupstar/${n}.png`, attributes: [{ trait_type: "Glow", value: "Violet" }] }));

beforeEach(() => {
  requests.length = 0;
  rarityRows.rows = [];
  rarityRows.failed = false;
  browse.collections = []; browse.nfts = [];
  Object.assign(market, { trading: false, listings: [], mine: [], events: [], history: [], state: { listed: false, price: null, seller: null }, listed: [] });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class {
    constructor(private callback: IntersectionObserverCallback) {}
    observe(target: Element) { this.callback([{ target, isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver); }
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
    const url = String(input); requests.push(url);
    if (url.includes("/accounts/0.0.1001/nfts")) return json({ nfts: [{ token_id: "0.0.7001", serial_number: 4, account_id: "0.0.1001", metadata }], links: { next: null } });
    if (url.includes("/market/topcollections/facts")) return json({ success: true, collections: [{ rank: 1, token: "0.0.8001", name: "Synthetic Stars", creator: "Made-up Studio", floor: 267, volume: 46099, sales: 106, owners: 151, supply: 2000, marketplaceUrl: "https://sentx.io/nft-marketplace/synthetic-stars" }, { token: "not-a-token", name: "Broken row" }] });
    if (url.includes("/market/facts")) return json({ success: true, volume24h: 123835, sales24h: 272, collectionsTracked: 4583 });
    if (url.includes("/collection/0.0.8001/facts")) return json({ success: true, token: "0.0.8001", name: "Synthetic Stars", creator: "Made-up Studio", floor: 267, highestOffer: 176, volume24h: 46099, owners: 151, supply: 2000, floor24hAgo: 280, marketplaceUrl: "https://evil.example/phish" });
    if (url.includes("/tokens/0.0.8001/nfts")) return json({ nfts: [1, 2].map((n) => ({ token_id: "0.0.8001", serial_number: n, account_id: "0.0.2002", metadata: starMeta(n) })), links: { next: null } });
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
  it("An owner opens the dedicated My offers market section even with no offers", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: /^My offers$/ }));
    expect(await screen.findByRole("region", { name: "My offers" })).toBeInTheDocument();
    expect(await screen.findByText(/No offers yet/)).toBeInTheDocument();
  });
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
    fireEvent.click(screen.getByRole("tab", { name: "My NFTs" }));
    fireEvent.click(await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" }));
    expect(await screen.findByRole("link", { name: /List for sale on SentX/ })).toBeInTheDocument();
  });
  it("An owner with in-app trading on sets a price and lists an NFT they hold without leaving Orion", async () => {
    market.trading = true;
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My NFTs" }));
    fireEvent.click(await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" }));
    const list = await screen.findByRole("button", { name: "List for sale" });
    expect(list).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Price in whole HBAR"), { target: { value: "250" } });
    fireEvent.click(list);
    await waitFor(() => expect(market.listed).toEqual(["0.0.7001/4/250"]));
  });
  it("An owner opening New listings sees NFTs for sale with their price and genuine rarity diamond", async () => {
    market.listings = [forSale(), forSale({ serial: 9, name: "Synthetic Star 9", price: 80, rarity: null })];
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "New listings" }));
    const tile = await screen.findByRole("button", { name: "View Synthetic Star 7 for 2,400 ℏ" });
    expect(within(tile).getByRole("img", { name: /Legendary rarity, rank 51/ })).toHaveAttribute("data-tier", "legendary");
    expect(within(screen.getByRole("button", { name: "View Synthetic Star 9 for 80 ℏ" })).queryByRole("img", { name: /rarity/ })).not.toBeInTheDocument();
  });
  it("An owner tapping a new listing sees its live price and, with trading on, a button to buy it", async () => {
    market.trading = true; market.listings = [forSale()]; market.state = { listed: true, price: 2400, seller: "0.0.2002" };
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "New listings" }));
    fireEvent.click(await screen.findByRole("button", { name: "View Synthetic Star 7 for 2,400 ℏ" }));
    expect(await screen.findByRole("button", { name: "Buy for 2,400 ℏ" })).toBeInTheDocument();
    expect(screen.getByText("0.0.2002")).toBeInTheDocument();
  });
  it("An owner viewing an NFT they hold sees the HBAR it was bought, sold and listed for", async () => {
    market.history = [
      { id: "h1", type: "listed", token: "0.0.7001", serial: 4, name: "Synthetic Comet", price: 2400, seller: "0.0.1001", buyer: null, at: Date.UTC(2026, 11, 31), images: [], rarity: null },
      { id: "h2", type: "sold", token: "0.0.7001", serial: 4, name: "Synthetic Comet", price: 1500, seller: "0.0.2002", buyer: "0.0.1001", at: Date.UTC(2026, 11, 1), images: [], rarity: null },
    ];
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My NFTs" }));
    fireEvent.click(await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" }));
    const history = await screen.findByRole("region", { name: "Price history" });
    expect(within(history).getByText("You bought this for").parentElement).toHaveTextContent("1,500 ℏ");
    expect(within(history).getByText(/Listed for/)).toHaveTextContent("2,400 ℏ");
    expect(within(history).getByText(/Sold for/)).toHaveTextContent("1,500 ℏ");
  });
  it("An owner opening Live sees listings and sales as they happen, and can show sales only", async () => {
    market.events = [
      { id: "a", type: "sold", token: "0.0.8001", serial: 3, name: "Synthetic Star 3", price: 300, seller: "0.0.2002", buyer: "0.0.3003", at: Date.now() - 60_000, images: [], rarity: null },
      { id: "b", type: "listed", token: "0.0.8001", serial: 5, name: "Synthetic Star 5", price: 120, seller: "0.0.2002", buyer: null, at: Date.now() - 90_000, images: [], rarity: null },
    ];
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Live" }));
    expect(await screen.findByRole("button", { name: "Sold: Synthetic Star 3" })).toHaveTextContent("300 ℏ");
    expect(screen.getByRole("button", { name: "Listed: Synthetic Star 5" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sold", pressed: false }));
    expect(screen.queryByRole("button", { name: "Listed: Synthetic Star 5" })).not.toBeInTheDocument();
  });
  it("An owner opening My listings sees what their wallet has for sale, marked as theirs", async () => {
    market.mine = [forSale({ seller: "0.0.1001" })];
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My listings" }));
    const tile = await screen.findByRole("button", { name: "View Synthetic Star 7 for 2,400 ℏ" });
    expect(within(tile).getByText("Your listing")).toBeInTheDocument();
  });
  it("An owner opening View NFT can explore the holographic angle and reset it", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My NFTs" }));
    fireEvent.click(await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" }));
    const viewer = screen.getByRole("region", { name: "NFT artwork viewer" });
    expect(viewer).toHaveAttribute("data-mode", "holographic");
    const artwork = await within(viewer).findByRole("img", { name: "Synthetic Comet" });
    expect(artwork).toHaveAttribute("src", "https://media.example/comet.png");
    const card = artwork.closest(".nft-hologram-card") as HTMLElement;
    fireEvent.keyDown(within(viewer).getByRole("group", { name: "Rotate NFT artwork" }), { key: "ArrowRight" });
    await waitFor(() => expect(card.style.getPropertyValue("--holo-y")).toBe("11deg"));
    fireEvent.click(within(viewer).getByRole("button", { name: "Reset viewing angle" }));
    await waitFor(() => expect(card.style.getPropertyValue("--holo-y")).toBe("7deg"));
  });
  it("An owner tilting the owned NFT sees it glide through in-between angles instead of jumping", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My NFTs" }));
    fireEvent.click(await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" }));
    const viewer = screen.getByRole("region", { name: "NFT artwork viewer" });
    const card = (await within(viewer).findByRole("img", { name: "Synthetic Comet" })).closest(".nft-hologram-card") as HTMLElement;
    const seen = new Set<string>();
    const watch = new MutationObserver(() => seen.add(card.style.getPropertyValue("--holo-y")));
    watch.observe(card, { attributes: true, attributeFilter: ["style"] });
    fireEvent.keyDown(within(viewer).getByRole("group", { name: "Rotate NFT artwork" }), { key: "ArrowRight" });
    await waitFor(() => expect(card.style.getPropertyValue("--holo-y")).toBe("11deg"));
    watch.disconnect();
    const between = [...seen].map(parseFloat).filter((value) => value > 7 && value < 11);
    expect(between.length).toBeGreaterThanOrEqual(3);
  });
  it("An owner sees a rarity diamond with the real SentX rank on an NFT they hold and inside its viewer", async () => {
    rarityRows.rows = [{ tokenaddress: "0.0.7001", serialId: 4, rarityRank: 51, rarityPct: "0.0102", nftcount: 5000, rarityColor: "rrank0", hideRarity: null }];
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My NFTs" }));
    const tile = await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" });
    const badge = await within(tile).findByRole("img", { name: /Legendary rarity, rank 51/ });
    expect(badge).toHaveAttribute("data-tier", "legendary");
    expect(badge).toHaveTextContent("51");
    fireEvent.click(tile);
    const viewer = screen.getByRole("region", { name: "NFT artwork viewer" });
    expect(within(viewer).getByRole("img", { name: /Legendary rarity, rank 51/ })).toHaveTextContent("Legendary");
  });
  it("An owner can retry unavailable rarity without losing the NFTs and then sees the real diamond", async () => {
    rarityRows.failed = true;
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My NFTs" }));
    const tile = await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" });
    expect(await screen.findByText("SentX rarity couldn’t load. Your NFTs are still here.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(tile).toBeInTheDocument();
    rarityRows.failed = false;
  Object.assign(market, { trading: false, listings: [], mine: [], events: [], history: [], state: { listed: false, price: null, seller: null }, listed: [] });
    rarityRows.rows = [{ tokenaddress: "0.0.7001", serialId: 4, rarityRank: 51, rarityPct: "0.0102", nftcount: 5000, rarityColor: "rrank0" }];
    fireEvent.click(screen.getByRole("button", { name: "Retry rarity" }));
    expect(await within(tile).findByRole("img", { name: /Legendary rarity, rank 51/ })).toHaveTextContent("51");
    expect(screen.queryByText("SentX rarity couldn’t load. Your NFTs are still here.")).not.toBeInTheDocument();
  });
  it("An owner refreshing NFTs also refreshes the genuine rarity diamonds", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My NFTs" }));
    const tile = await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" });
    const refresh = screen.getByRole("button", { name: "Refresh NFTs" });
    await waitFor(() => expect(refresh).toBeEnabled());
    rarityRows.rows = [{ tokenaddress: "0.0.7001", serialId: 4, rarityRank: 51, rarityPct: "0.0102", nftcount: 5000, rarityColor: "rrank0" }];
    fireEvent.click(refresh);
    expect(await within(tile).findByRole("img", { name: /Legendary rarity, rank 51/ })).toHaveTextContent("51");
  });
  it("An owner holding an NFT whose collection hides rarity, or has none published, sees no rarity diamond", async () => {
    rarityRows.rows = [{ tokenaddress: "0.0.7001", serialId: 4, rarityRank: 51, rarityPct: "0.0102", nftcount: 5000, rarityColor: "rrank0", hideRarity: 1 }];
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My NFTs" }));
    const tile = await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" });
    await screen.findByText("Synthetic Comet");
    expect(within(tile).queryByRole("img", { name: /rarity/ })).not.toBeInTheDocument();
  });
  it("An owner can switch the owned NFT to its original artwork without changing the picture", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My NFTs" }));
    fireEvent.click(await screen.findByRole("button", { name: "View NFT 0.0.7001 #4" }));
    const viewer = screen.getByRole("region", { name: "NFT artwork viewer" });
    fireEvent.click(within(viewer).getByRole("button", { name: "View original" }));
    expect(viewer).toHaveAttribute("data-mode", "original");
    expect(await within(viewer).findByRole("img", { name: "Synthetic Comet" })).toHaveAttribute("src", "https://media.example/comet.png");
    fireEvent.click(within(viewer).getByRole("button", { name: "View hologram" }));
    expect(viewer).toHaveAttribute("data-mode", "holographic");
  });
  it("An owner opening Market sees each collection's picture", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Market" }));
    const row = await screen.findByRole("button", { name: "View Synthetic Stars" });
    const picture = await within(row).findByRole("img", { name: "Synthetic Stars" });
    expect(picture).toHaveAttribute("src", "https://sentx.b-cdn.net/bafymadeupstar/1.png");
  });
  it("An owner whose first picture host fails still sees the collection's picture from the next host", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Market" }));
    const row = await screen.findByRole("button", { name: "View Synthetic Stars" });
    fireEvent.error(await within(row).findByRole("img", { name: "Synthetic Stars" }));
    expect(within(row).getByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://ipfs.filebase.io/ipfs/bafymadeupstar/1.png");
  });
  it("An owner sees the NFT picture when the first details host returns an error page", async () => {
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/tokens/0.0.8001/nfts")) return json({ nfts: [{ token_id: "0.0.8001", serial_number: 1, account_id: "0.0.2002", metadata: btoa("ipfs://sample-details/1.json") }], links: { next: null } });
      if (url === "https://ipfs.filebase.io/ipfs/sample-details/1.json") return Promise.resolve(new Response("<html>Temporarily unavailable</html>"));
      if (url === "https://gateway.pinata.cloud/ipfs/sample-details/1.json") return json({ name: "Synthetic Stars", image: "https://media.example/star.png" });
      return original(input, init);
    }));
    await openNfts();
    const row = await screen.findByRole("button", { name: "View Synthetic Stars" });
    expect(await within(row).findByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://media.example/star.png");
  });
  it("An owner sees artwork from an older multipart image upload", async () => {
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/tokens/0.0.8001/nfts")) return json({ nfts: [{ token_id: "0.0.8001", serial_number: 1, account_id: "0.0.2002", metadata: btoa(JSON.stringify({ name: "Synthetic Stars", image: "ar://sampleArt" })) }], links: { next: null } });
      if (url === "https://arweave.net/sampleArt") {
        const start = new TextEncoder().encode('--sample\r\ncontent-disposition: inline\r\n\r\n');
        const end = new TextEncoder().encode('\r\n--sample--');
        const bytes = new Uint8Array([...start, 137,80,78,71,13,10,26,10, ...end]);
        return Promise.resolve(new Response(bytes));
      }
      return original(input, init);
    }));
    const create = vi.fn((_blob: Blob) => "blob:synthetic-art");
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: create });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    await openNfts();
    const row = await screen.findByRole("button", { name: "View Synthetic Stars" });
    fireEvent.error(await within(row).findByRole("img", { name: "Synthetic Stars" }));
    await waitFor(() => expect(within(row).getByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "blob:synthetic-art"));
    fireEvent.load(within(row).getByRole("img", { name: "Synthetic Stars" }));
    expect(within(row).getByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("data-loaded", "true");
    expect(create.mock.calls[0]?.[0]).toMatchObject({ type: "image/png" });
  });
  it("An owner opening Market sees the picture of a collection that is a smart contract", async () => {
    const original = vi.mocked(fetch).getMockImplementation()!;
    const text = (value: string) => { const hex = Array.from(new TextEncoder().encode(value), (b) => b.toString(16).padStart(2, "0")).join(""); return "0x" + (32).toString(16).padStart(64, "0") + (hex.length / 2).toString(16).padStart(64, "0") + hex.padEnd(Math.ceil(hex.length / 64) * 64, "0"); };
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/tokens/0.0.8001/nfts")) return json({ nfts: [], links: { next: null } });
      if (url.endsWith("/contracts/call")) return json({ result: String(init?.body).includes("0x18160ddd") ? "0x" + (5).toString(16).padStart(64, "0") : text("https://details.example/star/1") });
      if (url.includes("/contracts/0.0.8001")) return json({ evm_address: "0x" + "cd".repeat(20) });
      if (url === "https://details.example/star/1") return json({ name: "Synthetic Stars #1", image: "https://media.example/contract-star.png" });
      return original(input, init);
    }));
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Market" }));
    const row = await screen.findByRole("button", { name: "View Synthetic Stars" });
    expect(await within(row).findByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://media.example/contract-star.png");
  });
  it("An owner sees an NFT picture whose file name contains a # sign", async () => {
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/tokens/0.0.8001/nfts")) return json({ nfts: [{ token_id: "0.0.8001", serial_number: 1, account_id: "0.0.2002", metadata: btoa(JSON.stringify({ name: "Synthetic Stars", image: "ipfs://bafymadeupstar/STAR#1.png" })) }], links: { next: null } });
      return original(input, init);
    }));
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Market" }));
    const row = await screen.findByRole("button", { name: "View Synthetic Stars" });
    expect(await within(row).findByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://sentx.b-cdn.net/bafymadeupstar/STAR%231.png");
  });
  it("An owner sees a collection whose artwork is a short film as a video", async () => {
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/tokens/0.0.8001/nfts")) return json({ nfts: [{ token_id: "0.0.8001", serial_number: 1, account_id: "0.0.2002", metadata: btoa(JSON.stringify({ name: "Synthetic Stars", image: "https://media.example/star-film.mp4" })) }], links: { next: null } });
      return original(input, init);
    }));
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Market" }));
    const row = await screen.findByRole("button", { name: "View Synthetic Stars" });
    const film = await within(row).findByLabelText("Synthetic Stars");
    expect(film.tagName).toBe("VIDEO");
    expect(film).toHaveAttribute("src", "https://media.example/star-film.mp4#t=0.1");
    fireEvent.loadedData(film);
    expect(within(row).getByLabelText("Synthetic Stars")).toHaveAttribute("data-loaded", "true");
  });
  it("An owner viewing New listings sees the published NFT picture when the supplied picture fails", async () => {
    market.listings = [forSale()];
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => String(input).endsWith("/tokens/0.0.8001/nfts/7")
      ? json({ token_id: "0.0.8001", serial_number: 7, account_id: "0.0.2002", metadata }) : original(input, init)));
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "New listings" }));
    const tile = await screen.findByRole("button", { name: "View Synthetic Star 7 for 2,400 ℏ" });
    fireEvent.error(within(tile).getByRole("img", { name: "Synthetic Star 7" }));
    await waitFor(() => expect(within(tile).getByRole("img", { name: "Synthetic Star 7" })).toHaveAttribute("src", "https://media.example/comet.png"));
    fireEvent.load(within(tile).getByRole("img", { name: "Synthetic Star 7" }));
    expect(within(tile).getByRole("img", { name: "Synthetic Star 7" })).toHaveAttribute("data-loaded", "true");
  });
  it("An owner viewing My listings sees the published NFT picture when the supplied picture fails", async () => {
    market.mine = [forSale({ seller: "0.0.1001" })];
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => String(input).endsWith("/tokens/0.0.8001/nfts/7")
      ? json({ token_id: "0.0.8001", serial_number: 7, account_id: "0.0.1001", metadata }) : original(input, init)));
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "My listings" }));
    const tile = await screen.findByRole("button", { name: "View Synthetic Star 7 for 2,400 ℏ" });
    fireEvent.error(within(tile).getByRole("img", { name: "Synthetic Star 7" }));
    await waitFor(() => expect(within(tile).getByRole("img", { name: "Synthetic Star 7" })).toHaveAttribute("src", "https://media.example/comet.png"));
  });
  it("An owner viewing Live activity sees the published NFT picture when the supplied picture fails", async () => {
    market.events = [{ id: "a", type: "sold", token: "0.0.8001", serial: 7, name: "Synthetic Star 7", price: 300, seller: "0.0.2002", buyer: "0.0.3003", at: Date.now(), images: ["https://media.example/broken.png"], rarity: null }];
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => String(input).endsWith("/tokens/0.0.8001/nfts/7")
      ? json({ token_id: "0.0.8001", serial_number: 7, account_id: "0.0.3003", metadata }) : original(input, init)));
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Live" }));
    const tile = await screen.findByRole("button", { name: "Sold: Synthetic Star 7" });
    fireEvent.error(within(tile).getByRole("img", { name: "Synthetic Star 7" }));
    await waitFor(() => expect(within(tile).getByRole("img", { name: "Synthetic Star 7" })).toHaveAttribute("src", "https://media.example/comet.png"));
  });
  it("An owner opening a collection sees on-chain artwork published in the NFT metadata", async () => {
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => String(input).includes("/tokens/0.0.8001/nfts")
      ? json({ nfts: [{ token_id: "0.0.8001", serial_number: 1, account_id: "0.0.2002", metadata: btoa(JSON.stringify({ image: "hcs://1/0.0.9001" })) }], links: { next: null } }) : original(input, init)));
    await openNfts();
    const tile = await screen.findByRole("button", { name: "View Synthetic Stars" });
    expect(await within(tile).findByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://kiloscribe.com/api/inscription-cdn/0.0.9001?network=mainnet");
  });
  it("An owner sees a collection picture when its metadata points directly to the original image", async () => {
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/tokens/0.0.8001/nfts")) return json({ nfts: [{ token_id: "0.0.8001", serial_number: 1, account_id: "0.0.2002", metadata: btoa("https://media.example/direct.png") }], links: { next: null } });
      if (url === "https://media.example/direct.png") return Promise.resolve(new Response("image bytes", { headers: { "content-type": "image/png" } }));
      return original(input, init);
    }));
    await openNfts();
    const tile = await screen.findByRole("button", { name: "View Synthetic Stars" });
    expect(await within(tile).findByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://media.example/direct.png");
  });
  it("An owner sees the published alternative picture when a collection uses an image_url field", async () => {
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => String(input).includes("/tokens/0.0.8001/nfts")
      ? json({ nfts: [{ token_id: "0.0.8001", serial_number: 1, account_id: "0.0.2002", metadata: btoa(JSON.stringify({ image_url: "https://media.example/alternative.png" })) }], links: { next: null } }) : original(input, init)));
    await openNfts();
    const tile = await screen.findByRole("button", { name: "View Synthetic Stars" });
    expect(await within(tile).findByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://media.example/alternative.png");
  });
  it("An owner sees genuine artwork from the collection when its first NFT has no picture", async () => {
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => String(input).includes("/tokens/0.0.8001/nfts")
      ? json({ nfts: [
        { token_id: "0.0.8001", serial_number: 1, account_id: "0.0.2002", metadata: btoa(JSON.stringify({ name: "No published picture" })) },
        { token_id: "0.0.8001", serial_number: 2, account_id: "0.0.2002", metadata: starMeta(2) },
      ], links: { next: null } }) : original(input, init)));
    await openNfts();
    const tile = await screen.findByRole("button", { name: "View Synthetic Stars" });
    expect(await within(tile).findByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://sentx.b-cdn.net/bafymadeupstar/2.png");
  });
  it("An owner sees a collection's genuine indexed picture even when its original metadata host is unavailable", async () => {
    browse.nfts = [{ token: "0.0.8001", serial: 1, name: "Synthetic Star 1", images: ["https://media.example/indexed-star.png"] }];
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/tokens/0.0.8001/nfts")) return json({ nfts: [{ token_id: "0.0.8001", serial_number: 1, account_id: "0.0.2002", metadata: btoa("https://details.example/unavailable.json") }], links: { next: null } });
      if (String(input) === "https://details.example/unavailable.json") return json({}, 503);
      return original(input, init);
    }));
    await openNfts();
    const tile = await screen.findByRole("button", { name: "View Synthetic Stars" });
    expect(await within(tile).findByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://media.example/indexed-star.png");
  });
  it("An owner sees original collection artwork when the indexed collection picture fails", async () => {
    browse.nfts = [{ token: "0.0.8001", serial: 1, name: "Synthetic Star 1", images: ["https://media.example/indexed-star.png"] }];
    let available = false;
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/tokens/0.0.8001/nfts")) return json({ nfts: [{ token_id: "0.0.8001", serial_number: 1, account_id: "0.0.2002", metadata: btoa("https://details.example/unavailable.json") }], links: { next: null } });
      if (String(input) === "https://details.example/unavailable.json") return available ? json({ image: "ipfs://bafymadeupstar/1.png" }) : json({}, 503);
      return original(input, init);
    }));
    await openNfts();
    const tile = await screen.findByRole("button", { name: "View Synthetic Stars" });
    const picture = await within(tile).findByRole("img", { name: "Synthetic Stars" });
    expect(picture).toHaveAttribute("src", "https://media.example/indexed-star.png");
    available = true;
    fireEvent.error(picture);
    await waitFor(() => expect(within(tile).getByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://sentx.b-cdn.net/bafymadeupstar/1.png"), { timeout: 3000 });
  });
  it("An owner sees the exact NFT's indexed picture in Live activity when its metadata host is unavailable", async () => {
    market.events = [{ id: "a", type: "sold", token: "0.0.8001", serial: 7, name: "Synthetic Star 7", price: 300, seller: "0.0.2002", buyer: "0.0.3003", at: Date.now(), images: [], rarity: null }];
    browse.nfts = [{ token: "0.0.8001", serial: 7, name: "Synthetic Star 7", images: ["https://media.example/indexed-star7.png"] }];
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Live" }));
    const tile = await screen.findByRole("button", { name: "Sold: Synthetic Star 7" });
    expect(await within(tile).findByRole("img", { name: "Synthetic Star 7" })).toHaveAttribute("src", "https://media.example/indexed-star7.png");
  });
  it("An owner sees the correct Live activity picture when burned NFTs have shifted its collection page", async () => {
    const { getSentxCollectionNfts } = await import("@/lib/sentx.functions");
    const api = vi.mocked(getSentxCollectionNfts);
    const original = api.getMockImplementation()!;
    market.events = [{ id: "a", type: "sold", token: "0.0.8003", serial: 153, name: "Synthetic Star 153", price: 300, seller: "0.0.2002", buyer: "0.0.3003", at: Date.now(), images: [], rarity: null }];
    api.mockImplementation(async (args) => {
      const data = args?.data;
      if (!data || typeof data !== "object" || !("token" in data) || data["token"] !== "0.0.8003") return original(args);
      const serial = "page" in data && data["page"] === 2 ? 153 : 180;
      return { nfts: [{ token: "0.0.8003", serial, name: "Synthetic Star", images: [`https://media.example/star${serial}.png`], listed: false, price: null, seller: null, listedAt: null, rarity: null }], total: 200, more: true, error: null };
    });
    try {
      await openNfts();
      fireEvent.click(screen.getByRole("tab", { name: "Live" }));
      const tile = await screen.findByRole("button", { name: "Sold: Synthetic Star 153" });
      expect(await within(tile).findByRole("img", { name: "Synthetic Star 153" })).toHaveAttribute("src", "https://media.example/star153.png");
    } finally { api.mockImplementation(original); }
  });
  it("An owner reconnecting to the internet gets a fresh picture attempt without refreshing the marketplace", async () => {
    await openNfts();
    const tile = await screen.findByRole("button", { name: "View Synthetic Stars" });
    const picture = await within(tile).findByRole("img", { name: "Synthetic Stars" });
    fireEvent.error(picture);
    expect(within(tile).getByRole("img", { name: "Synthetic Stars" })).toHaveAttribute("src", "https://ipfs.filebase.io/ipfs/bafymadeupstar/1.png");
    fireEvent(window, new Event("online"));
    const recovered = within(tile).getByRole("img", { name: "Synthetic Stars" });
    expect(recovered).toHaveAttribute("src", "https://sentx.b-cdn.net/bafymadeupstar/1.png");
    fireEvent.load(recovered);
    fireEvent(window, new Event("online"));
    expect(recovered).toHaveAttribute("data-loaded", "true");
  });
  it("An owner whose PNG hosts temporarily fail gets a fresh image attempt rather than an incorrect video", async () => {
    await openNfts();
    const tile = await screen.findByRole("button", { name: "View Synthetic Stars" });
    await within(tile).findByRole("img", { name: "Synthetic Stars" });
    vi.useFakeTimers();
    try {
      for (let index = 0; index < 3; index++) fireEvent.error(within(tile).getByRole("img", { name: "Synthetic Stars" }));
      await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
      const image = within(tile).getByRole("img", { name: "Synthetic Stars" });
      expect(image).toHaveAttribute("src", "https://sentx.b-cdn.net/bafymadeupstar/1.png?retry=1");
      fireEvent.load(image);
      expect(image).toHaveAttribute("data-loaded", "true");
    } finally { vi.useRealTimers(); }
  });
  it("An owner tapping an NFT in a market collection sees its picture, owner and traits, and can go back", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Market" }));
    fireEvent.click(await screen.findByRole("button", { name: "View Synthetic Stars" }));
    fireEvent.click(await screen.findByRole("button", { name: "View item #2" }));
    expect(await screen.findByRole("heading", { name: "Synthetic Star 2" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Synthetic Star 2" })).toHaveAttribute("src", "https://sentx.b-cdn.net/bafymadeupstar/2.png");
    expect(screen.getByText("0.0.2002")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Traits" })).getByText("Violet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Buy or make an offer on SentX/ })).toHaveAttribute("href", "https://sentx.io/nft-marketplace/collections");
    fireEvent.click(screen.getByRole("button", { name: "Back to collection" }));
    expect(await screen.findByRole("button", { name: "View item #1" })).toBeInTheDocument();
  });
  it("An owner opening Create finds the NFT minter inside Studio", async () => {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    expect(screen.getByRole("button", { name: "Create collection and mint" })).toBeInTheDocument();
  });
});

describe("The market lists collections, and each collection shows every NFT with its status", () => {
  const stars = { token: "0.0.8001", name: "Synthetic Stars", creator: "", floor: 267, volume: 900000, sales: 40, owners: 151, supply: 2000, url: "https://sentx.io/nft-marketplace/synthetic-stars", listed: 12 };
  const nft = (serial: number, price: number | null) => ({ token: "0.0.8001", serial, name: `Synthetic Star ${serial}`, images: [`https://media.example/star${serial}.png`], listed: price !== null, price, seller: price !== null ? "0.0.2002" : null, listedAt: null, rarity: null });
  async function openCollections() {
    await openNfts();
    fireEvent.click(screen.getByRole("tab", { name: "Market" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Collections" }));
  }
  it("An owner opening Collections sees each collection with how many NFTs it has and how many are for sale", async () => {
    browse.collections = [stars, { ...stars, token: "0.0.8002", name: "Synthetic Moons", supply: 500, listed: 3 }];
    await openCollections();
    const card = await screen.findByRole("button", { name: "Browse Synthetic Stars" });
    expect(within(card).getByText("2,000")).toBeInTheDocument();
    expect(within(card).getByText("12")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Browse Synthetic Moons" })).toBeInTheDocument();
  });
  it("An owner opening a collection sees every NFT marked for sale with its price or not listed", async () => {
    browse.collections = [stars];
    browse.nfts = [nft(1, 800), nft(2, null), nft(3, null)];
    await openCollections();
    fireEvent.click(await screen.findByRole("button", { name: "Browse Synthetic Stars" }));
    expect(await screen.findByRole("button", { name: "View Synthetic Star 1, for sale at 800 ℏ" })).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: "View Synthetic Star 2, not listed" })).getByText("Not listed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View Synthetic Star 3, not listed" })).toBeInTheDocument();
  });
  it("An owner choosing For sale in a collection sees only the NFTs that are listed", async () => {
    browse.collections = [stars];
    browse.nfts = [nft(1, 800), nft(2, null)];
    await openCollections();
    fireEvent.click(await screen.findByRole("button", { name: "Browse Synthetic Stars" }));
    fireEvent.click(await screen.findByRole("button", { name: "For sale" }));
    expect(await screen.findByRole("button", { name: "View Synthetic Star 1, for sale at 800 ℏ" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "View Synthetic Star 2, not listed" })).not.toBeInTheDocument());
  });
  it("An owner browsing every NFT in a collection sees its published picture when the supplied picture fails", async () => {
    browse.collections = [stars];
    browse.nfts = [nft(7, 800)];
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => String(input).endsWith("/tokens/0.0.8001/nfts/7")
      ? json({ token_id: "0.0.8001", serial_number: 7, account_id: "0.0.2002", metadata }) : original(input, init)));
    await openCollections();
    fireEvent.click(await screen.findByRole("button", { name: "Browse Synthetic Stars" }));
    const tile = await screen.findByRole("button", { name: "View Synthetic Star 7, for sale at 800 ℏ" });
    fireEvent.error(within(tile).getByRole("img", { name: "Synthetic Star 7" }));
    await waitFor(() => expect(within(tile).getByRole("img", { name: "Synthetic Star 7" })).toHaveAttribute("src", "https://media.example/comet.png"));
  });
});

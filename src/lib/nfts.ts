import { MIRROR } from "./hedera";
import { readBlocklist } from "./guard";
import { parseTypedAccountId } from "./recipient";

export type Nft = { token_id: string; serial_number: number; account_id: string; metadata: string };
export type NftPage = { nfts: Nft[]; links: { next: string | null } };

export async function getNfts(account: string, next?: string): Promise<NftPage> {
  const url = next ? new URL(next, MIRROR) : new URL(`/api/v1/accounts/${account}/nfts?limit=24&order=desc`, MIRROR);
  if (url.origin !== MIRROR || !url.pathname.startsWith(`/api/v1/accounts/${account}/nfts`)) throw new Error("NFT mirror: invalid page.");
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("NFT mirror: collection unavailable. Try again.");
  return response.json();
}

const TOKEN_ID = /^0\.0\.\d{1,12}$/;

/** First NFTs of a collection, lowest serial first, for covers and browsing. */
export async function getCollectionNfts(token: string, next?: string, limit = 12): Promise<NftPage> {
  if (!TOKEN_ID.test(token)) throw new Error("NFT mirror: invalid collection.");
  const url = next ? new URL(next, MIRROR) : new URL(`/api/v1/tokens/${token}/nfts?limit=${limit}&order=asc`, MIRROR);
  if (url.origin !== MIRROR || !url.pathname.startsWith(`/api/v1/tokens/${token}/nfts`)) throw new Error("NFT mirror: invalid page.");
  const from = Number(url.searchParams.get("contract"));
  if (Number.isSafeInteger(from) && from > 0) return getContractNfts(token, from, limit);
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("NFT mirror: collection unavailable. Try again.");
  const page: NftPage = await response.json();
  // Some collections are smart contracts rather than Hedera tokens, so the token list is empty; read those from the contract.
  if (!next && Array.isArray(page.nfts) && page.nfts.length === 0) return getContractNfts(token, 1, limit).catch(() => page);
  return page;
}

const word = (value: number) => value.toString(16).padStart(64, "0");

async function contractCall(to: string, data: string): Promise<string | null> {
  try {
    const response = await fetch(`${MIRROR}/api/v1/contracts/call`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to, data, block: "latest" }), signal: AbortSignal.timeout(15000) });
    if (!response.ok) return null;
    const result: unknown = (await response.json()).result;
    return typeof result === "string" && /^0x[0-9a-f]*$/i.test(result) ? result.slice(2) : null;
  } catch { return null; }
}

/** The text a contract returns, decoded from its standard encoding. */
function contractText(hex: string | null): string | null {
  if (!hex || hex.length < 128) return null;
  const offset = Number.parseInt(hex.slice(0, 64), 16) * 2;
  const length = Number.parseInt(hex.slice(offset, offset + 64), 16);
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || length < 1 || length > 4096) return null;
  const body = hex.slice(offset + 64, offset + 64 + length * 2);
  if (body.length !== length * 2) return null;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(body.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16))); } catch { return null; }
}

/** NFTs of a contract-based collection (the ERC-721 kind), read through the public mirror; nothing here signs or spends. */
async function getContractNfts(token: string, from: number, limit: number): Promise<NftPage> {
  const empty: NftPage = { nfts: [], links: { next: null } };
  const lookup = await fetch(`${MIRROR}/api/v1/contracts/${token}`, { signal: AbortSignal.timeout(15000) });
  if (!lookup.ok) return empty;
  const address: unknown = (await lookup.json()).evm_address;
  if (typeof address !== "string" || !/^0x[0-9a-f]{40}$/i.test(address)) return empty;
  const supply = Number.parseInt((await contractCall(address, "0x18160ddd")) ?? "", 16);
  const last = Number.isSafeInteger(supply) && supply > 0 ? Math.min(supply, from + limit - 1) : from + limit - 1;
  const serials = Array.from({ length: Math.max(last - from + 1, 0) }, (_, index) => from + index);
  const links = await Promise.all(serials.map((serial) => contractCall(address, `0xc87b56dd${word(serial)}`).then(contractText)));
  const nfts = serials.flatMap((serial, index) => { const link = links[index]; return link ? [{ token_id: token, serial_number: serial, account_id: "", metadata: btoa(unescape(encodeURIComponent(link))) }] : []; });
  const more = Number.isSafeInteger(supply) ? last < supply : nfts.length === serials.length;
  return { nfts, links: { next: more && nfts.length ? `/api/v1/tokens/${token}/nfts?contract=${last + 1}` : null } };
}

// Hosts that serve IPFS files, tried in order: several older hosts no longer serve files, so every IPFS link is re-pointed here.
// SentX's picture host answers first for the collections on its market; the public hosts cover everything else.
const IPFS_HOSTS = ["https://sentx.b-cdn.net/", "https://ipfs.filebase.io/ipfs/", "https://gateway.pinata.cloud/ipfs/"];
const IPFS_PATH = /^https:\/\/[a-z0-9.-]+\/ipfs\/([a-z0-9]{40,}(?:[/?#].*)?)$/i;
const IPFS_SUBDOMAIN = /^https:\/\/([a-z0-9]{40,})\.ipfs\.[a-z0-9.-]+(\/.*)?$/i;
const SENTX_IPFS_PATH = /^https:\/\/sentx\.b-cdn\.net\/([a-z0-9]{40,}(?:[/?#].*)?)$/i;
const BARE_CID = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{50,})(\/.*)?$/;

function safeUrl(source: string): string | null {
  try {
    const url = new URL(source);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return null;
    if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".localhost") || host.endsWith(".internal") || /^[\d.]+$/.test(host) || host.includes(":")) return null;
    return url.href;
  } catch { return null; }
}

/** Every safe address a piece of NFT media can be read from, best first. Only public HTTPS; never HTML or script schemes. */
export function nftUrls(value: unknown): string[] {
  if (typeof value !== "string" || value.length > 4096) return [];
  const text = value.trim();
  const inscribed = /^hcs:\/\/\d+\/(0\.0\.\d{1,12})$/.exec(text);
  if (inscribed) return [`https://kiloscribe.com/api/inscription-cdn/${inscribed[1]}?network=mainnet`, `https://sentx.b-cdn.net/${text}?optimizer=image`];
  let ipfs: string | null = null;
  if (text.startsWith("ipfs://")) ipfs = text.slice(7).replace(/^ipfs\//, "");
  else if (BARE_CID.test(text)) ipfs = text;
  else { const path = IPFS_PATH.exec(text) ?? SENTX_IPFS_PATH.exec(text), sub = IPFS_SUBDOMAIN.exec(text); if (path) ipfs = path[1] ?? null; else if (sub) ipfs = `${sub[1]}${sub[2] ?? ""}`; }
  // A "#" inside an IPFS file name is part of the name, not a page anchor, so it must be escaped to reach the file.
  if (ipfs) ipfs = ipfs.replace(/#/g, "%23");
  const sources = ipfs ? IPFS_HOSTS.map((host) => host + ipfs) : [text.startsWith("ar://") ? `https://arweave.net/${text.slice(5)}` : text];
  return sources.map(safeUrl).filter((url): url is string => !!url);
}

export const nftUrl = (value: unknown): string | null => nftUrls(value)[0] ?? null;

export type NftTrait = { trait: string; value: string };
export type NftMetadata = { name: string; description: string; image: string | null; images: string[]; traits: NftTrait[] };

function traits(value: unknown): NftTrait[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 40).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const r = row as Record<string, unknown>, trait = r["trait_type"], v = r["value"];
    if (typeof trait !== "string" || !trait.trim() || (typeof v !== "string" && typeof v !== "number")) return [];
    return [{ trait: trait.trim().slice(0, 40), value: String(v).slice(0, 60) }];
  });
}

/** Public hosts often miss a file on the first ask and have it moments later, so callers ask again instead of showing a blank. */
export class NftMediaBusy extends Error { constructor() { super("NFT details are still loading from the network."); } }

export async function getNftMetadata(nft: Nft): Promise<NftMetadata> {
  const fallback: NftMetadata = { name: `${nft.token_id} #${nft.serial_number}`, description: "", image: null, images: [], traits: [] };
  try {
    const decoded = atob(nft.metadata).trim();
    let text = decoded;
    const urls = nftUrls(decoded);
    if (urls.length) {
      let found: string | null = null;
      for (const url of urls) {
        try {
          const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(6000) });
          if (response.ok) {
            // A few collections point straight to their artwork rather than a JSON document.
            if (/^(image|video)\//i.test(response.headers.get("content-type") ?? "")) return { ...fallback, image: urls[0] ?? null, images: urls };
            const candidate = await response.text();
            // A gateway may return an HTML error page with HTTP 200; do not cache it as missing metadata.
            const content = candidate.trim();
            if (content.startsWith("{") || content.startsWith("--")) { found = candidate; break; }
          }
        } catch { /* try the next host */ }
      }
      if (found === null) throw new NftMediaBusy();
      text = found;
    }
    if (text.length > 1_000_000) return fallback;
    // Some older uploads wrap the details in a multipart envelope; the details are the JSON object inside it.
    if (text.startsWith("--") && text.includes("{")) text = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    const metadata = JSON.parse(text);
    const images = [...new Set([...nftUrls(metadata.image), ...nftUrls(metadata.image_url), ...nftUrls(metadata.animation_url)])];
    return { name: typeof metadata.name === "string" ? metadata.name.slice(0, 200) : fallback.name, description: typeof metadata.description === "string" ? metadata.description.slice(0, 2000) : "", image: images[0] ?? null, images, traits: traits(metadata.attributes) };
  } catch (error) { if (error instanceof NftMediaBusy) throw error; return fallback; }
}

export async function preflightNft(from: string, to: string, token: string, serial: number) {
  const fromId = parseTypedAccountId(from);
  const toId = parseTypedAccountId(to);
  const tokenId = parseTypedAccountId(token);
  if (!fromId || !toId || !tokenId || !Number.isSafeInteger(serial) || serial < 1) throw new Error("NFT transfer: invalid account or NFT.");
  from = fromId; to = toId; token = tokenId;
  if (from === to) throw new Error("Recipient check: cannot send to yourself.");
  if (readBlocklist().includes(to)) throw new Error("Recipient check: account is on your blocked list.");
  const read = async (path: string) => {
    const response = await fetch(`${MIRROR}/api/v1/${path}`, { signal: AbortSignal.timeout(15000) });
    if (response.status === 404) throw new Error("NFT transfer: account or NFT not found on mainnet.");
    if (!response.ok) throw new Error("NFT mirror: verification unavailable. Try again.");
    return response.json();
  };
  const [nft, recipient, collection, associations] = await Promise.all([
    read(`tokens/${token}/nfts/${serial}`), read(`accounts/${to}`), read(`tokens/${token}`), read(`accounts/${to}/tokens?token.id=${token}&limit=1`),
  ]);
  if (nft.account_id !== from || nft.deleted) throw new Error("NFT ownership: this wallet no longer owns this NFT.");
  if (collection.type !== "NON_FUNGIBLE_UNIQUE" || collection.deleted) throw new Error("NFT transfer: collection is not active.");
  if (recipient.deleted) throw new Error("Recipient check: account is deleted.");
  if (recipient.receiver_sig_required) throw new Error("Recipient check: this account must co-sign. Not supported.");
  const association = associations.tokens?.find((row: { token_id: string }) => row.token_id === token);
  if (association?.freeze_status === "FROZEN" || association?.kyc_status === "REVOKED") throw new Error("NFT transfer: recipient's token association is frozen or lacks KYC.");
  if (!association && recipient.max_automatic_token_associations !== -1 && Number(recipient.max_automatic_token_associations ?? 0) <= Number(recipient.used_automatic_token_associations ?? 0)) throw new Error("NFT association: recipient must add this collection before receiving it.");
}
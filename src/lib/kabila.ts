// Kabila's NFT marketplace service, called from the browser with the wallet owner's own session.
// Nothing here signs: every row is validated, and kabila-trade.ts checks each purchase before a key touches it.
const API = "https://labs.kabila.app/api";
const ITEMS = `${API}/marketplace/manager/nft-items`;
export const KABILA_HOME = "https://market.kabila.app";
/** The marketplace account an owner lets move one NFT while it is listed. */
export const KABILA_MARKET_ACCOUNT = "0.0.4824758";
/** Kabila's code for prices in HBAR. */
export const KABILA_HBAR = "0.0.1062664";
const ACCOUNT = /^0\.0\.\d{1,12}$/;

export type KabilaListing = { tokenId: string; serial: number; price: number; seller: string; name: string };

export const kabilaLoginMessage = (now = Date.now()) => `Kabila wallet authentication-${Math.floor(now / 1e6)}`;
export const kabilaActionMessage = (now = Date.now()) => `Kabila wallet authentication-${Math.floor(now / 3e5)}`;

/** Prices are whole HBAR amounts with at most two decimals, so the reviewed figure is exactly what is sent. */
export function parseListingPrice(value: string): number | null {
  const text = value.trim().replace(/,/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) return null;
  const price = Number(text);
  return price >= 1 && price <= 100_000_000 ? price : null;
}

function listing(row: unknown): KabilaListing | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const tokenId = r["tokenId"], serial = r["serialNumber"], price = r["price"], seller = r["sellerId"], name = r["name"];
  if (typeof tokenId !== "string" || !ACCOUNT.test(tokenId) || typeof seller !== "string" || !ACCOUNT.test(seller)) return null;
  if (typeof serial !== "number" || !Number.isSafeInteger(serial) || serial < 1) return null;
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0 || price > 1e11) return null;
  if (r["currency"] !== undefined && r["currency"] !== KABILA_HBAR) return null;
  if (typeof r["buyerId"] === "string" && r["buyerId"]) return null; // already sold
  return { tokenId, serial, price, seller, name: typeof name === "string" && name.trim() ? name.trim().slice(0, 80) : `#${serial}` };
}

async function call(method: string, url: string, options: { body?: unknown; token?: string; missing?: boolean } = {}): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method, credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(20000),
      headers: { "Content-Type": "application/json", ...(options.token ? { auth: `Bearer ${options.token}` } : {}) },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
  } catch { throw new Error("Kabila is unreachable right now. Nothing was signed or spent."); }
  if (response.status === 404 && options.missing) return null;
  const text = await response.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* non-JSON reply */ }
  if (!response.ok) {
    const reason = body && typeof body === "object" ? (body as Record<string, unknown>)["message"] : null;
    throw new Error(`Kabila declined: ${typeof reason === "string" && reason ? reason.slice(0, 160) : `error ${response.status}`}`);
  }
  return body;
}

const list = (body: unknown): unknown[] => {
  if (Array.isArray(body)) return body;
  if (body && typeof body === "object") for (const key of ["data", "items", "docs", "results"]) { const rows = (body as Record<string, unknown>)[key]; if (Array.isArray(rows)) return rows; }
  return [];
};

/** Cheapest NFTs for sale in one collection. */
export async function getKabilaListings(tokenId: string, limit = 12): Promise<KabilaListing[]> {
  if (!ACCOUNT.test(tokenId)) return [];
  const query = new URLSearchParams({ tokenIds: tokenId, limit: String(limit), orderBy: "price", orderDir: "ASC", fields: "tokenId,serialNumber,price,currency,sellerId,name,buyerId" });
  const body = await call("GET", `${ITEMS}?${query}`, { missing: true });
  return list(body).map(listing).filter((row): row is KabilaListing => !!row && row.tokenId === tokenId).sort((a, b) => a.price - b.price).slice(0, limit);
}

/** One NFT's live listing, or null when it is not for sale. */
export async function getKabilaListing(tokenId: string, serial: number): Promise<KabilaListing | null> {
  if (!ACCOUNT.test(tokenId) || !Number.isSafeInteger(serial) || serial < 1) return null;
  const row = listing(await call("GET", `${ITEMS}/${tokenId}/serial-number/${serial}`, { missing: true }));
  return row && row.tokenId === tokenId && row.serial === serial ? row : null;
}

export async function kabilaLogin(accountId: string, signature: string): Promise<string> {
  const body = await call("POST", `${API}/users/login`, { body: { accountId, signature } });
  const token = body && typeof body === "object" ? (body as Record<string, unknown>)["token"] : null;
  if (typeof token !== "string" || !token) throw new Error("Kabila sign-in failed. Nothing was spent.");
  return token;
}

/** The unsigned purchase Kabila prepared; kabila-trade.ts verifies it before any signature. */
export async function kabilaPurchase(token: string, tokenId: string, serial: number): Promise<string> {
  const body = await call("POST", `${ITEMS}/cart`, { token, body: [{ tokenId, serialNumber: serial }] });
  const transaction = body && typeof body === "object" ? (body as Record<string, unknown>)["transaction"] : null;
  if (typeof transaction !== "string" || !/^[A-Za-z0-9+/=]{20,20000}$/.test(transaction)) throw new Error("Kabila did not return a purchase to review. Nothing was spent.");
  return transaction;
}

export const kabilaSubmitPurchase = (token: string, signatureMap: string) => call("POST", `${ITEMS}/transactions`, { token, body: { signatureMap } });

export const kabilaCreateListing = (token: string, tokenId: string, serial: number, price: number) =>
  call("POST", ITEMS, { token, body: [{ tokenId, serialNumber: serial, allowOffers: false, currency: KABILA_HBAR, minOfferPrice: price, price }] });

export const kabilaRemoveListing = (token: string, signature: string, tokenId: string, serial: number) =>
  call("DELETE", ITEMS, { token, body: { signature, nftItems: [{ tokenId, serialNumber: serial }] } });

export const priceLabel = (price: number) => `${price.toLocaleString("en-US", { maximumFractionDigits: 2 })} ℏ`;

// Buying, listing and delisting on Kabila with the wallet's own signer. Browser-only (imports the Hedera SDKs).
// A purchase is prepared by Kabila, so it is decoded and checked here before the key signs: it may only take
// the reviewed HBAR price and must deliver the chosen NFT to this wallet.
import { deviceKey, signMode, approveNftForMarket, revokeNftForMarket } from "./signer";
import { IS_TESTNET, NETWORK } from "./network";
import { MIRROR } from "./hedera";
import { getNftReceiveState } from "./nft-receive";
import { KABILA_MARKET_ACCOUNT, getKabilaListing, kabilaActionMessage, kabilaCreateListing, kabilaLogin, kabilaLoginMessage, kabilaPurchase, kabilaRemoveListing, kabilaSubmitPurchase, parseListingPrice, type KabilaListing } from "./kabila";

const MAX_FEE_TINYBARS = 5n * 100_000_000n;
const fromBase64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const toBase64 = (bytes: Uint8Array) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };

function varint(n: number) { const out: number[] = []; while (n > 127) { out.push((n & 127) | 128); n = Math.floor(n / 128); } out.push(n); return out; }
const field = (no: number, bytes: Uint8Array) => Uint8Array.from([(no << 3) | 2, ...varint(bytes.length), ...bytes]);

/** First length-delimited value of a protobuf field, or null. */
function firstField(bytes: Uint8Array, wanted: number): Uint8Array | null {
  let i = 0;
  const read = () => { let value = 0, shift = 1; for (;;) { const b = bytes[i++]; if (b === undefined) throw new Error("truncated"); value += (b & 127) * shift; if (b < 128) return value; shift *= 128; } };
  try {
    while (i < bytes.length) {
      const tag = read(), no = Math.floor(tag / 8), type = tag % 8;
      if (type === 0) read();
      else if (type === 1) i += 8;
      else if (type === 5) i += 4;
      else if (type === 2) { const length = read(); const value = bytes.subarray(i, i + length); if (value.length !== length) return null; i += length; if (no === wanted) return value; }
      else return null;
    }
  } catch { return null; }
  return null;
}

export type CheckedPurchase = { bodyBytes: Uint8Array; txId: string; payTinybars: bigint };
type Sdk = typeof import("@hashgraph/sdk");

/** Decodes Kabila's prepared purchase and refuses anything but "pay at most the reviewed price, receive this NFT". */
export function checkPurchase(sdk: Sdk, encoded: string, want: { buyer: string; tokenId: string; serial: number; price: number }): CheckedPurchase {
  const refuse = (why: string) => new Error(`Purchase stopped before signing: ${why}. Nothing was spent.`);
  const raw = fromBase64(encoded);
  let bodyBytes: Uint8Array = raw;
  let tx: import("@hashgraph/sdk").Transaction;
  try { tx = sdk.Transaction.fromBytes(field(5, field(1, raw))); }
  catch {
    // Some services return the wrapped transaction instead of its body.
    const single = firstField(raw, 5) ?? firstField(firstField(raw, 1) ?? new Uint8Array(), 5);
    const body = single ? firstField(single, 1) : null;
    if (!body) throw refuse("the marketplace sent something Orion cannot read");
    bodyBytes = body;
    try { tx = sdk.Transaction.fromBytes(field(5, field(1, body))); } catch { throw refuse("the marketplace sent something Orion cannot read"); }
  }
  if (!(tx instanceof sdk.TransferTransaction)) throw refuse("it is not a simple purchase");
  let net = 0n;
  for (const [account, amount] of tx.hbarTransfers) if (account.toString() === want.buyer) net += BigInt(amount.toTinybars().toString());
  const cap = BigInt(Math.round(want.price * 100)) * 1_000_000n;
  if (net > 0n) throw refuse("it does not pay the seller");
  if (-net > cap) throw refuse(`it asks for ${(Number(-net) / 1e8).toLocaleString("en-US")} HBAR, more than the ${want.price.toLocaleString("en-US")} HBAR you reviewed`);
  for (const [, accounts] of tx.tokenTransfers) for (const [account, amount] of accounts) if (account.toString() === want.buyer && amount.isNegative()) throw refuse("it would also take tokens from this wallet");
  let delivered = false;
  for (const [token, moves] of tx.nftTransfers) for (const move of moves) {
    if (move.sender.toString() === want.buyer) throw refuse("it would take an NFT from this wallet");
    if (token.toString() === want.tokenId && Number(move.serial.toString()) === want.serial && move.recipient.toString() === want.buyer) delivered = true;
  }
  if (!delivered) throw refuse("it does not deliver this NFT to your wallet");
  const payer = tx.transactionId?.accountId?.toString();
  if (!tx.transactionId || !payer) throw refuse("it has no transaction number");
  if (payer === want.buyer && BigInt((tx.maxTransactionFee ?? new sdk.Hbar(0)).toTinybars().toString()) > MAX_FEE_TINYBARS) throw refuse("its network fee limit is too high");
  return { bodyBytes, txId: tx.transactionId.toString(), payTinybars: -net };
}

/** A wallet's signature in the form Hedera services expect. */
async function signBytes(accountId: string, passphrase: string, bytes: Uint8Array): Promise<string> {
  const key = await deviceKey(accountId, passphrase);
  const signature = key.sign(bytes);
  const ed = key.publicKey.toBytesRaw().length === 32;
  return toBase64(field(1, Uint8Array.from([...field(1, key.publicKey.toBytesRaw()), ...field(ed ? 3 : 6, signature)])));
}

async function walletConnector(accountId: string) {
  const { getWcSigner, getConnector } = await import("./walletconnect");
  if (!(await getWcSigner(accountId))) throw new Error("Wallet session ended. Reconnect your wallet.");
  return getConnector();
}

async function signMessage(accountId: string, passphrase: string, message: string): Promise<string> {
  if (signMode(accountId).kind === "wallet") {
    const result = await (await walletConnector(accountId)).signMessage({ signerAccountId: `${NETWORK.caipChainId}:${accountId}`, message });
    const map = (result as unknown as { signatureMap?: unknown }).signatureMap;
    if (typeof map !== "string" || !map) throw new Error("The wallet did not sign in to Kabila.");
    return map;
  }
  return signBytes(accountId, passphrase, new TextEncoder().encode(`\x19Hedera Signed Message:\n${message.length}${message}`));
}

async function signPurchase(accountId: string, passphrase: string, bodyBytes: Uint8Array): Promise<string> {
  if (signMode(accountId).kind === "wallet") {
    const result = await (await walletConnector(accountId)).signTransaction({ signerAccountId: `${NETWORK.caipChainId}:${accountId}`, transactionBody: toBase64(bodyBytes) });
    const map = (result as unknown as { signatureMap?: unknown }).signatureMap;
    if (typeof map !== "string" || !map) throw new Error("The wallet did not approve the purchase. Nothing was spent.");
    return map;
  }
  return signBytes(accountId, passphrase, bodyBytes);
}

function ready(accountId: string) {
  if (IS_TESTNET) throw new Error("Kabila trading is available on Hedera mainnet only.");
  if (signMode(accountId).kind === "none") throw new Error("Connect a signing wallet first.");
}

async function owner(tokenId: string, serial: number): Promise<string | null> {
  const response = await fetch(`${MIRROR}/api/v1/tokens/${tokenId}/nfts/${serial}`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok) return null;
  const body = await response.json() as { account_id?: unknown };
  return typeof body.account_id === "string" ? body.account_id : null;
}

const login = async (accountId: string, passphrase: string) => kabilaLogin(accountId, await signMessage(accountId, passphrase, kabilaLoginMessage()));

/** Buys one listed NFT. Resolves with the transaction number only once the NFT is in this wallet. */
export async function buyOnKabila(accountId: string, reviewed: KabilaListing, passphrase: string): Promise<string> {
  ready(accountId);
  const live = await getKabilaListing(reviewed.tokenId, reviewed.serial);
  if (!live) throw new Error("This NFT is no longer for sale.");
  if (live.seller === accountId) throw new Error("This is your own listing.");
  if (live.price > reviewed.price) throw new Error(`The price rose to ${live.price.toLocaleString("en-US")} HBAR. Review it again before buying.`);
  const receive = await getNftReceiveState(accountId, reviewed.tokenId);
  if (!receive.associated && !receive.unlimited && receive.freeSlots < 1) throw new Error("Add this collection to your wallet first, then buy.");
  const sdk = await import("@hashgraph/sdk");
  const token = await login(accountId, passphrase);
  const checked = checkPurchase(sdk, await kabilaPurchase(token, reviewed.tokenId, reviewed.serial), { buyer: accountId, tokenId: reviewed.tokenId, serial: reviewed.serial, price: reviewed.price });
  await kabilaSubmitPurchase(token, await signPurchase(accountId, passphrase, checked.bodyBytes));
  for (let attempt = 0; attempt < 10; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 2500 : 2000));
    if ((await owner(reviewed.tokenId, reviewed.serial).catch(() => null)) === accountId) return checked.txId;
  }
  throw new Error("Kabila accepted the purchase, but the NFT has not arrived yet. Check My NFTs in a minute before trying again.");
}

/** Lists one owned NFT. Kabila's marketplace account is allowed to move only this NFT; that is undone if listing fails. */
export async function listOnKabila(accountId: string, tokenId: string, serial: number, priceText: string, passphrase: string): Promise<string> {
  ready(accountId);
  const price = parseListingPrice(priceText);
  if (price === null) throw new Error("Enter a price of at least 1 HBAR with up to two decimals.");
  if ((await owner(tokenId, serial)) !== accountId) throw new Error("This wallet no longer owns this NFT.");
  const token = await login(accountId, passphrase);
  const txId = await approveNftForMarket(accountId, tokenId, serial, KABILA_MARKET_ACCOUNT, passphrase);
  try { await kabilaCreateListing(token, tokenId, serial, price); }
  catch (error) {
    const undone = await revokeNftForMarket(accountId, tokenId, serial, passphrase).then(() => true, () => false);
    throw new Error(`${(error as Error).message}. ${undone ? "The marketplace permission was removed again." : "The marketplace permission could not be removed; use Remove from sale to take it back."}`);
  }
  return txId;
}

/** Takes a listing down and removes the marketplace's permission over the NFT. */
export async function delistOnKabila(accountId: string, tokenId: string, serial: number, passphrase: string): Promise<string> {
  ready(accountId);
  const token = await login(accountId, passphrase);
  if (await getKabilaListing(tokenId, serial)) await kabilaRemoveListing(token, await signMessage(accountId, passphrase, kabilaActionMessage()), tokenId, serial);
  return revokeNftForMarket(accountId, tokenId, serial, passphrase);
}

// Buying, listing and delisting on SentX with the wallet's own signer. Browser-only (imports the Hedera SDKs).
// SentX prepares each transaction, so it is decoded and checked here before the key signs it: a purchase may only
// pay the reviewed price and must deliver the chosen NFT; a listing may only let SentX move that one NFT.
import { deviceKey, signMode } from "./signer";
import { confirmedReceipt, requireResolvedTransactions, trackedSubmit } from "./transaction-status";
import { createHederaClient, IS_TESTNET } from "./network";
import { MIRROR } from "./hedera";
import { getNftReceiveState } from "./nft-receive";
import { confirmSentxTrade, getSentxNftState, prepareSentxTrade } from "./sentx.functions";
import { parseListPrice } from "./sentx";

type Sdk = typeof import("@hashgraph/sdk");
type Tx = import("@hashgraph/sdk").Transaction;
const MAX_FEE_TINYBARS = 10n * 100_000_000n;
const refuse = (why: string) => new Error(`Stopped before signing: ${why}. Nothing was signed or spent.`);
const fromBase64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

function decode(sdk: Sdk, encoded: string): Tx {
  try { return sdk.Transaction.fromBytes(fromBase64(encoded)); }
  catch { throw refuse("SentX sent something Orion cannot read"); }
}

/** The transaction must carry a number, and when this wallet pays the network fee its limit must be small. */
function checkEnvelope(sdk: Sdk, tx: Tx, account: string, mustPay: boolean) {
  const payer = tx.transactionId?.accountId?.toString();
  if (!tx.transactionId || !payer) throw refuse("it has no transaction number");
  if (mustPay && payer !== account) throw refuse("it is not paid for by this wallet");
  if (payer === account && BigInt((tx.maxTransactionFee ?? new sdk.Hbar(0)).toTinybars().toString()) > MAX_FEE_TINYBARS) throw refuse("its network fee limit is too high");
  return tx.transactionId.toString();
}

/** A purchase: pays at most the reviewed HBAR price, takes nothing else, and delivers this NFT to the buyer. */
export function checkBuy(sdk: Sdk, encoded: string, want: { buyer: string; token: string; serial: number; price: number }) {
  const tx = decode(sdk, encoded);
  if (!(tx instanceof sdk.TransferTransaction)) throw refuse("it is not a simple purchase");
  let net = 0n;
  for (const [account, amount] of tx.hbarTransfers) if (account.toString() === want.buyer) net += BigInt(amount.toTinybars().toString());
  const cap = BigInt(Math.round(want.price * 100)) * 1_000_000n;
  if (net > 0n) throw refuse("it does not pay for the NFT");
  if (-net > cap) throw refuse(`it asks for ${(Number(-net) / 1e8).toLocaleString("en-US")} HBAR, more than the ${want.price.toLocaleString("en-US")} HBAR you reviewed`);
  for (const [, accounts] of tx.tokenTransfers) for (const [account, amount] of accounts) if (account.toString() === want.buyer && amount.isNegative()) throw refuse("it would also take tokens from this wallet");
  let delivered = false;
  for (const [token, moves] of tx.nftTransfers) for (const move of moves) {
    if (move.sender.toString() === want.buyer) throw refuse("it would take an NFT from this wallet");
    if (token.toString() === want.token && Number(move.serial.toString()) === want.serial && move.recipient.toString() === want.buyer) delivered = true;
  }
  if (!delivered) throw refuse("it does not deliver this NFT to your wallet");
  return { tx, txId: checkEnvelope(sdk, tx, want.buyer, false), payTinybars: -net };
}

type NftAllowance = { tokenId: { toString(): string }; ownerAccountId: { toString(): string } | null; spenderAccountId?: { toString(): string } | null; serialNumbers: { toString(): string }[] | null; allSerials?: boolean | null; delegatingSpender?: unknown };
const onlyThisNft = (rows: NftAllowance[], want: { owner: string; token: string; serial: number }) => rows.length > 0 && rows.every((row) =>
  row.tokenId.toString() === want.token && (!row.ownerAccountId || row.ownerAccountId.toString() === want.owner) && !row.allSerials && !row.delegatingSpender
  && Array.isArray(row.serialNumbers) && row.serialNumbers.length === 1 && Number(row.serialNumbers[0]?.toString()) === want.serial);

/** A listing: lets SentX's marketplace account move this one NFT and nothing else — no HBAR, no tokens, no whole collection. */
export function checkList(sdk: Sdk, encoded: string, want: { owner: string; token: string; serial: number; spender: string | null }) {
  const tx = decode(sdk, encoded);
  if (!(tx instanceof sdk.AccountAllowanceApproveTransaction)) throw refuse("it is not a single-NFT listing permission");
  if (tx.hbarApprovals.length > 0) throw refuse("it would let the marketplace spend your HBAR");
  if (tx.tokenApprovals.length > 0) throw refuse("it would let the marketplace spend your tokens");
  const rows = tx.tokenNftApprovals as unknown as NftAllowance[];
  if (!onlyThisNft(rows, want)) throw refuse("it covers more than this one NFT");
  if (!want.spender || !/^0\.0\.\d{1,12}$/.test(want.spender) || want.spender === want.owner || rows.some((row) => row.spenderAccountId?.toString() !== want.spender)) throw refuse("it names an unexpected marketplace account");
  return { tx, txId: checkEnvelope(sdk, tx, want.owner, true) };
}

/** A delisting: only removes the marketplace's permission over this one NFT. */
export function checkUnlist(sdk: Sdk, encoded: string, want: { owner: string; token: string; serial: number }) {
  const tx = decode(sdk, encoded);
  if (!(tx instanceof sdk.AccountAllowanceDeleteTransaction)) throw refuse("it is not a removal of this NFT's listing permission");
  if (!onlyThisNft(tx.tokenNftAllowanceDeletions as unknown as NftAllowance[], want)) throw refuse("it covers more than this one NFT");
  return { tx, txId: checkEnvelope(sdk, tx, want.owner, true) };
}

function ready(accountId: string) {
  if (IS_TESTNET) throw new Error("SentX trading is available on Hedera mainnet only.");
  if (signMode(accountId).kind === "none") throw new Error("Connect a signing wallet first.");
}

/** Checks SentX's prepared transaction, signs it with this wallet and waits for Hedera to confirm it. */
const answered = (error: unknown): never => {
  const message = (error as Error).message;
  throw message.startsWith("Status unknown") ? error : new Error(`Hedera answered ${message}. Nothing changed.`);
};
async function signChecked(accountId: string, passphrase: string, encoded: string, check: (sdk: Sdk, encoded: string) => { tx: Tx }): Promise<string> {
  // An earlier transaction with no confirmed result must be settled first, so a trade is never paid twice.
  await requireResolvedTransactions(accountId);
  if (signMode(accountId).kind === "wallet") {
    const { getWcSigner } = await import("./walletconnect");
    const signer = await getWcSigner(accountId);
    if (!signer) throw new Error("Wallet session ended. Reconnect your wallet.");
    const sdk = (await import("@hiero-ledger/sdk")) as unknown as Sdk;
    const { tx } = check(sdk, encoded);
    const run = tx as unknown as { executeWithSigner(s: unknown): Promise<{ transactionId: { toString(): string }; getReceiptWithSigner(s: unknown): Promise<{ status: { toString(): string } }> }> };
    const result = await trackedSubmit(accountId, tx, () => run.executeWithSigner(signer));
    await confirmedReceipt(accountId, result, () => result.getReceiptWithSigner(signer)).catch(answered);
    return result.transactionId.toString();
  }
  const sdk = await import("@hashgraph/sdk");
  const { tx } = check(sdk, encoded);
  const key = await deviceKey(accountId, passphrase);
  const client = createHederaClient(sdk).setOperator(accountId, key);
  try {
    await tx.sign(key);
    const result = await trackedSubmit(accountId, tx, () => tx.execute(client));
    await confirmedReceipt(accountId, result, () => result.getReceipt(client)).catch(answered);
    return result.transactionId.toString();
  } finally { client.close(); }
}

async function owner(token: string, serial: number): Promise<string | null> {
  const response = await fetch(`${MIRROR}/api/v1/tokens/${token}/nfts/${serial}`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok) return null;
  const body = await response.json() as { account_id?: unknown };
  return typeof body.account_id === "string" ? body.account_id : null;
}

async function confirm(kind: "buy" | "list" | "unlist", code: string, transactionId: string, account: string) {
  let last = { ok: false, retryable: true, message: "SentX did not confirm this." };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 4000));
    last = await confirmSentxTrade({ data: { kind, code, transactionId, account } }).catch(() => ({ ok: false, retryable: true, message: "SentX could not be reached." }));
    if (last.ok || !last.retryable) break;
  }
  return last;
}

async function prepare(kind: "buy" | "list" | "unlist", account: string, token: string, serial: number, price?: number) {
  const prepared = await prepareSentxTrade({ data: { kind, token, serial, account, ...(price !== undefined ? { price } : {}) } });
  if (!prepared.ok) throw new Error(prepared.message);
  if (prepared.evm) throw new Error("This collection is a smart-contract collection, which Orion cannot trade safely yet. Nothing was signed.");
  return prepared;
}

/** Buys one listed NFT at no more than the reviewed price. Resolves with the transaction number once Hedera confirms it. */
export async function buyOnSentx(accountId: string, reviewed: { token: string; serial: number; price: number }, passphrase: string): Promise<string> {
  ready(accountId);
  const live = await getSentxNftState({ data: { token: reviewed.token, serial: reviewed.serial, buyer: accountId } });
  if (live.error) throw new Error(live.error);
  if (!live.state.listed || live.state.price === null) throw new Error("This NFT is no longer for sale.");
  if (live.state.seller === accountId) throw new Error("This is your own listing.");
  if (live.state.price > reviewed.price) throw new Error(`The price rose to ${live.state.price.toLocaleString("en-US")} HBAR. Review it again before buying.`);
  if (live.quote && !live.quote.quotable) throw new Error(live.quote.reason === "IN_CHECKOUT" ? "Someone else is checking out this NFT right now. Try again in a minute." : "SentX cannot sell this NFT inside Orion right now.");
  if (live.quote?.affordable === false) throw new Error("This wallet does not hold enough HBAR for this NFT.");
  const receive = await getNftReceiveState(accountId, reviewed.token);
  if (!receive.associated && !receive.unlimited && receive.freeSlots < 1) throw new Error("Add this collection to your wallet first, then buy.");
  const prepared = await prepare("buy", accountId, reviewed.token, reviewed.serial, live.state.price);
  const txId = await signChecked(accountId, passphrase, prepared.bytes, (sdk, bytes) => checkBuy(sdk, bytes, { buyer: accountId, token: reviewed.token, serial: reviewed.serial, price: reviewed.price }));
  // The purchase itself is final on Hedera; this only lets SentX record the sale.
  await confirm("buy", prepared.code, txId, accountId).catch(() => null);
  return txId;
}

/** Lists one owned NFT (or changes its price). SentX may move only this NFT, and only when someone pays the price. */
export async function listOnSentx(accountId: string, token: string, serial: number, priceText: string, passphrase: string): Promise<string> {
  ready(accountId);
  const price = parseListPrice(priceText);
  if (price === null) throw new Error("Enter a whole number of HBAR, at least 1.");
  if ((await owner(token, serial)) !== accountId) throw new Error("This wallet no longer owns this NFT.");
  const prepared = await prepare("list", accountId, token, serial, price);
  const txId = await signChecked(accountId, passphrase, prepared.bytes, (sdk, bytes) => checkList(sdk, bytes, { owner: accountId, token, serial, spender: prepared.spender }));
  const saved = await confirm("list", prepared.code, txId, accountId);
  if (!saved.ok) throw new Error(`Your approval went through, but SentX did not save the listing (${saved.message}). The NFT is not for sale; try listing it again.`);
  return txId;
}

/** Takes a listing down and removes SentX's permission over the NFT. */
export async function unlistOnSentx(accountId: string, token: string, serial: number, passphrase: string): Promise<string> {
  ready(accountId);
  const prepared = await prepare("unlist", accountId, token, serial);
  const txId = await signChecked(accountId, passphrase, prepared.bytes, (sdk, bytes) => checkUnlist(sdk, bytes, { owner: accountId, token, serial }));
  const saved = await confirm("unlist", prepared.code, txId, accountId);
  if (!saved.ok) throw new Error(`SentX's permission over this NFT was removed, so it can no longer be sold, but SentX has not taken the listing down yet (${saved.message}).`);
  return txId;
}

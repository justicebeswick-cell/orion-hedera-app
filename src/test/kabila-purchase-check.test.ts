import { describe, expect, it, vi } from "vitest";
import * as sdk from "@hashgraph/sdk";

vi.mock("@/lib/signer", () => ({ deviceKey: vi.fn(), signMode: () => ({ kind: "device" }), approveNftForMarket: vi.fn(), revokeNftForMarket: vi.fn() }));
import { checkPurchase } from "@/lib/kabila-trade";
import { parseListingPrice } from "@/lib/kabila";

const BUYER = "0.0.1001", SELLER = "0.0.2002", MARKET = "0.0.4824758";
const want = { buyer: BUYER, tokenId: "0.0.8001", serial: 7, price: 100 };
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
type Build = (tx: sdk.TransferTransaction) => sdk.TransferTransaction;
function prepared(build: Build, whole = false) {
  const tx = build(new sdk.TransferTransaction()).setTransactionId(sdk.TransactionId.generate(MARKET)).setNodeAccountIds([new sdk.AccountId(3)]).setMaxTransactionFee(new sdk.Hbar(2)).freeze();
  if (whole) return base64(tx.toBytes());
  const body = (tx as unknown as { _signedTransactions: { get(i: number): { bodyBytes: Uint8Array } } })._signedTransactions.get(0).bodyBytes;
  return base64(body);
}
const nft = (serial = 7) => new sdk.NftId(sdk.TokenId.fromString("0.0.8001"), serial);
const pay = (hbar: number): Build => (tx) => tx.addHbarTransfer(BUYER, new sdk.Hbar(-hbar)).addHbarTransfer(SELLER, new sdk.Hbar(hbar));
const fair: Build = (tx) => pay(100)(tx).addApprovedNftTransfer(nft(), SELLER, BUYER);

describe("A marketplace purchase is checked before the wallet signs it", () => {
  it("A purchase that pays the reviewed price and delivers the NFT is accepted", () => {
    const checked = checkPurchase(sdk, prepared(fair), want);
    expect(checked.payTinybars).toBe(10_000_000_000n);
    expect(checked.txId.startsWith(MARKET)).toBe(true);
  });
  it("The same purchase sent as a whole transaction signs the same body", () => {
    expect(checkPurchase(sdk, prepared(fair, true), want).payTinybars).toBe(10_000_000_000n);
  });
  it("A purchase asking for more than the reviewed price is refused", () => {
    expect(() => checkPurchase(sdk, prepared((tx) => pay(100.01)(tx).addApprovedNftTransfer(nft(), SELLER, BUYER)), want)).toThrow(/more than the 100 HBAR you reviewed/);
  });
  it("A purchase that sends the NFT to someone else is refused", () => {
    expect(() => checkPurchase(sdk, prepared((tx) => pay(100)(tx).addApprovedNftTransfer(nft(), SELLER, "0.0.3003")), want)).toThrow(/does not deliver this NFT/);
  });
  it("A purchase that delivers a different serial is refused", () => {
    expect(() => checkPurchase(sdk, prepared((tx) => pay(100)(tx).addApprovedNftTransfer(nft(8), SELLER, BUYER)), want)).toThrow(/does not deliver this NFT/);
  });
  it("A purchase that also takes an NFT from the buyer is refused", () => {
    expect(() => checkPurchase(sdk, prepared((tx) => fair(tx).addNftTransfer(new sdk.NftId(sdk.TokenId.fromString("0.0.7001"), 4), BUYER, SELLER)), want)).toThrow(/take an NFT from this wallet/);
  });
  it("A purchase that also takes tokens from the buyer is refused", () => {
    expect(() => checkPurchase(sdk, prepared((tx) => fair(tx).addTokenTransfer("0.0.55", BUYER, -5).addTokenTransfer("0.0.55", SELLER, 5)), want)).toThrow(/take tokens from this wallet/);
  });
  it("Something that is not a purchase is refused", () => {
    expect(() => checkPurchase(sdk, base64(new TextEncoder().encode("not a transaction at all")), want)).toThrow(/Nothing was spent/);
  });
});

describe("A listing price is exact", () => {
  it("Accepts whole and two-decimal HBAR prices and rejects anything else", () => {
    expect(parseListingPrice("250")).toBe(250);
    expect(parseListingPrice("1,250.50")).toBe(1250.5);
    for (const bad of ["", "0", "0.5", "-4", "1.234", "abc", "1e9"]) expect(parseListingPrice(bad)).toBeNull();
  });
});

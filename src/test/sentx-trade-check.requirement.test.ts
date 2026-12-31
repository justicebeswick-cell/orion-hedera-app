import { describe, expect, it, vi } from "vitest";
import * as sdk from "@hashgraph/sdk";

vi.mock("@/lib/signer", () => ({ deviceKey: vi.fn(), signMode: () => ({ kind: "device" }) }));
vi.mock("@/lib/sentx.functions", () => ({ confirmSentxTrade: vi.fn(), getSentxNftState: vi.fn(), prepareSentxTrade: vi.fn() }));
import { checkBuy, checkList, checkUnlist } from "@/lib/sentx-trade";

const ME = "0.0.1001", SELLER = "0.0.2002", MARKET = "0.0.3003", TOKEN = "0.0.8001";
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const prepared = <T extends sdk.Transaction>(tx: T, payer = ME, fee = 2) => base64(tx.setTransactionId(sdk.TransactionId.generate(payer)).setNodeAccountIds([new sdk.AccountId(3)]).setMaxTransactionFee(new sdk.Hbar(fee)).freeze().toBytes());
const nft = (serial = 7, token = TOKEN) => new sdk.NftId(sdk.TokenId.fromString(token), serial);
const pay = (hbar: number) => new sdk.TransferTransaction().addHbarTransfer(ME, new sdk.Hbar(-hbar)).addHbarTransfer(SELLER, new sdk.Hbar(hbar));
const buy = { buyer: ME, token: TOKEN, serial: 7, price: 100 };
const mine = { owner: ME, token: TOKEN, serial: 7 };

describe("Every marketplace trade is checked before the wallet signs it", () => {
  it("A buyer's purchase that pays the reviewed price and delivers the NFT is accepted", () => {
    expect(checkBuy(sdk, prepared(pay(100).addApprovedNftTransfer(nft(), SELLER, ME)), buy).payTinybars).toBe(10_000_000_000n);
  });
  it("A buyer's purchase asking for more than the reviewed price is refused", () => {
    expect(() => checkBuy(sdk, prepared(pay(100.01).addApprovedNftTransfer(nft(), SELLER, ME)), buy)).toThrow(/more than the 100 HBAR you reviewed/);
  });
  it("A buyer's purchase that delivers the NFT to someone else, or a different NFT, is refused", () => {
    expect(() => checkBuy(sdk, prepared(pay(100).addApprovedNftTransfer(nft(), SELLER, "0.0.4004")), buy)).toThrow(/does not deliver this NFT/);
    expect(() => checkBuy(sdk, prepared(pay(100).addApprovedNftTransfer(nft(8), SELLER, ME)), buy)).toThrow(/does not deliver this NFT/);
  });
  it("A buyer's purchase that also takes an NFT or tokens from the buyer is refused", () => {
    expect(() => checkBuy(sdk, prepared(pay(100).addApprovedNftTransfer(nft(), SELLER, ME).addNftTransfer(nft(1, "0.0.8002"), ME, SELLER)), buy)).toThrow(/take an NFT from this wallet/);
    expect(() => checkBuy(sdk, prepared(pay(100).addApprovedNftTransfer(nft(), SELLER, ME).addTokenTransfer("0.0.9009", ME, -5).addTokenTransfer("0.0.9009", SELLER, 5)), buy)).toThrow(/take tokens from this wallet/);
  });
  it("A buyer is never asked to sign something that is not a purchase", () => {
    expect(() => checkBuy(sdk, prepared(new sdk.AccountAllowanceApproveTransaction().approveHbarAllowance(ME, MARKET, new sdk.Hbar(100))), buy)).toThrow(/not a simple purchase/);
    expect(() => checkBuy(sdk, "bm90IGEgdHJhbnNhY3Rpb24=", buy)).toThrow(/cannot read/);
  });
  it("A seller's listing that lets the marketplace move only the listed NFT is accepted", () => {
    expect(checkList(sdk, prepared(new sdk.AccountAllowanceApproveTransaction().approveTokenNftAllowance(nft(), ME, MARKET)), { ...mine, spender: MARKET }).txId.startsWith(ME)).toBe(true);
  });
  it("A seller's listing that would cover the whole collection, another NFT, HBAR or tokens is refused", () => {
    const list = (tx: sdk.AccountAllowanceApproveTransaction) => () => checkList(sdk, prepared(tx), { ...mine, spender: MARKET });
    expect(list(new sdk.AccountAllowanceApproveTransaction().approveTokenNftAllowanceAllSerials(TOKEN, ME, MARKET))).toThrow(/more than this one NFT/);
    expect(list(new sdk.AccountAllowanceApproveTransaction().approveTokenNftAllowance(nft(8), ME, MARKET))).toThrow(/more than this one NFT/);
    expect(list(new sdk.AccountAllowanceApproveTransaction().approveTokenNftAllowance(nft(), ME, MARKET).approveTokenNftAllowance(nft(9), ME, MARKET))).toThrow(/more than this one NFT/);
    expect(list(new sdk.AccountAllowanceApproveTransaction().approveTokenNftAllowance(nft(), ME, MARKET).approveHbarAllowance(ME, MARKET, new sdk.Hbar(5)))).toThrow(/spend your HBAR/);
    expect(list(new sdk.AccountAllowanceApproveTransaction().approveTokenNftAllowance(nft(), ME, MARKET).approveTokenAllowance("0.0.9009", ME, MARKET, 5))).toThrow(/spend your tokens/);
  });
  it("A seller's listing naming a different marketplace account than SentX announced is refused", () => {
    expect(() => checkList(sdk, prepared(new sdk.AccountAllowanceApproveTransaction().approveTokenNftAllowance(nft(), ME, "0.0.6666")), { ...mine, spender: MARKET })).toThrow(/unexpected marketplace account/);
    expect(() => checkList(sdk, prepared(new sdk.AccountAllowanceApproveTransaction().approveTokenNftAllowance(nft(), ME, MARKET)), { ...mine, spender: null })).toThrow(/unexpected marketplace account/);
  });
  it("A seller removing a listing only signs the removal of that one NFT's permission", () => {
    expect(checkUnlist(sdk, prepared(new sdk.AccountAllowanceDeleteTransaction().deleteAllTokenNftAllowances(nft(), ME)), mine).txId.startsWith(ME)).toBe(true);
    expect(() => checkUnlist(sdk, prepared(new sdk.AccountAllowanceDeleteTransaction().deleteAllTokenNftAllowances(nft(8), ME)), mine)).toThrow(/more than this one NFT/);
    expect(() => checkUnlist(sdk, prepared(pay(1)), mine)).toThrow(/not a removal/);
  });
  it("A trade with a network fee limit above 10 HBAR for this wallet is refused", () => {
    expect(() => checkUnlist(sdk, prepared(new sdk.AccountAllowanceDeleteTransaction().deleteAllTokenNftAllowances(nft(), ME), ME, 11), mine)).toThrow(/fee limit is too high/);
  });
});

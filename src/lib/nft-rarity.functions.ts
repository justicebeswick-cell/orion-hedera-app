import { setResponseHeader } from "@tanstack/react-start/server";
import { createServerFn } from "@tanstack/react-start";
import { sentxRarities, sentxRead } from "./sentx.server";
import type { NftRarity } from "./nft-rarity";

const ACCOUNT = /^0\.0\.\d{1,12}$/;
const MAX_NFTS = 400;

/** Genuine SentX rarity for the wallet's collectibles, read on the server with the owner's SentX connection. */
export const getWalletNftRarities = createServerFn({ method: "GET" })
  .inputValidator((input: { accountId: string }) => {
    const accountId = typeof input?.accountId === "string" ? input.accountId.trim() : "";
    if (!ACCOUNT.test(accountId)) throw new Error("Choose a numbered Hedera account.");
    return { accountId };
  })
  .handler(async ({ data }): Promise<NftRarity[]> => {
    setResponseHeader("Cache-Control", "public, max-age=30");
    const items: { token: string; serial: number }[] = [];
    let startToken: string | undefined;
    try {
      for (let page = 0; page < 4 && items.length < MAX_NFTS; page += 1) {
        const body = await sentxRead("token/accountnfts", { account: data.accountId, limit: 100, startToken });
        const rows = Array.isArray(body["nfts"]) ? body["nfts"] : [];
        for (const row of rows) {
          const token = (row as Record<string, unknown> | null)?.["tokenAddress"], serial = Number((row as Record<string, unknown> | null)?.["serial"]);
          if (typeof token === "string" && ACCOUNT.test(token) && Number.isSafeInteger(serial) && serial > 0) items.push({ token, serial });
        }
        if (typeof body["next"] !== "string" || !body["next"] || rows.length === 0) break;
        startToken = body["next"];
      }
    } catch { throw new Error("NFT rarity is unavailable."); }
    return sentxRarities(items.slice(0, MAX_NFTS));
  });

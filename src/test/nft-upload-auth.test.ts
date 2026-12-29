import { afterEach, describe, expect, it, vi } from "vitest";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { issueNftUploadChallenge, nftUploadMessage, verifyNftUploadProof } from "@/lib/nft-upload-auth.server";

afterEach(() => vi.unstubAllGlobals());

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

describe("NFT upload wallet challenge", () => {
  it("issues a challenge bound to the numbered account", async () => {
    const issued = await issueNftUploadChallenge("0.0.1234");
    const parts = issued.message.split(":");
    expect(issued.token).toContain(".");
    expect(issued.message).toBe(nftUploadMessage("0.0.1234", parts[3]!, Number(parts[4])));
  });

  it("rejects a forged challenge before talking to the mirror node", async () => {
    await expect(
      verifyNftUploadProof({
        accountId: "0.0.1234",
        challenge: "forged.token",
        signature: "00".repeat(64),
      }),
    ).rejects.toThrow(/expired|match/i);
  });

  it("accepts a signature from the account key on the mirror node", async () => {
    const { secretKey, publicKey } = secp256k1.keygen();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      key: { _type: "ECDSA_SECP256K1", key: toHex(publicKey) },
    }))));
    const issued = await issueNftUploadChallenge("0.0.1234");
    const signature = secp256k1.sign(keccak_256(new TextEncoder().encode(issued.message)), secretKey, { prehash: false });
    await expect(verifyNftUploadProof({
      accountId: "0.0.1234",
      challenge: issued.token,
      signature: toHex(signature),
    })).resolves.toBeUndefined();
  });
});

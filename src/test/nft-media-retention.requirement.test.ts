import { afterEach, describe, expect, it, vi } from "vitest";
import { runWithStartContext } from "@tanstack/start-storage-context";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
const storage = vi.hoisted(() => ({ remove: vi.fn(), list: vi.fn(), download: vi.fn(), upload: vi.fn() }));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => new Request("http://localhost") }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: async () => ({ data: true, error: null }), storage: { from: () => storage } } }));
import { uploadNftMedia } from "@/lib/nft-upload.functions";
import { issueNftUploadChallenge } from "@/lib/nft-upload-auth.server";
const hex = (v: Uint8Array) => Array.from(v, (b) => b.toString(16).padStart(2, "0")).join("");
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });
describe("Uploading new artwork never deletes files an existing NFT may use", () => {
  it("An owner uploads new artwork without deleting an older unconfirmed media record", async () => {
    const { secretKey, publicKey } = secp256k1.keygen();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ key: { _type: "ECDSA_SECP256K1", key: hex(publicKey) } })));
    storage.list.mockResolvedValue({ data: [{ name: "pending-old.png.json" }], error: null });
    storage.download.mockResolvedValue({ data: new Blob([JSON.stringify({ createdAt: 1, image: "old.png", metadata: "old.json", confirmed: false })]), error: null });
    storage.upload.mockResolvedValue({ error: null });
    const challenge = await issueNftUploadChallenge("0.0.1001");
    const signature = hex(secp256k1.sign(keccak_256(new TextEncoder().encode(challenge.message)), secretKey, { prehash: false }));
    await runWithStartContext({
      request: new Request("http://localhost"), startOptions: {},
      getRouter: () => { throw new Error("The upload test does not use a router"); },
      contextAfterGlobalMiddlewares: {}, executedRequestMiddlewares: new Set(), handlerType: "serverFn",
    }, () => uploadNftMedia({ data: { accountId: "0.0.1001", challenge: challenge.token, signature, image: btoa(String.fromCharCode(137,80,78,71,13,10,26,10)), type: "image/png", name: "Synthetic artwork", description: "A test upload", origin: "http://localhost" } }));
    expect(storage.upload).toHaveBeenCalledTimes(3);
    expect(storage.remove).not.toHaveBeenCalled();
    expect(storage.list).not.toHaveBeenCalled();
  });
});

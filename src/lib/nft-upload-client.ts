import { deviceKey } from "./signer";
import { issueNftUploadChallenge } from "./nft-upload.functions";

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function messageBytes(text: string): Uint8Array {
  const encoded = new TextEncoder().encode(text);
  const bytes = new Uint8Array(encoded.length);
  bytes.set(encoded);
  return bytes;
}

/** Prove control of the device wallet key before an NFT picture is stored. */
export async function proveNftUpload(accountId: string, passphrase: string) {
  const challenge = await issueNftUploadChallenge({ data: { accountId } });
  const key = await deviceKey(accountId, passphrase);
  const signature = key.sign(messageBytes(challenge.message));
  return { accountId, challenge: challenge.token, signature: toHex(signature) };
}

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { CANONICAL_ORIGIN } from "./payment-links";
import { callerBucket } from "./client-ip";
import { detectNftImageType } from "./nft-media";
import { issueNftUploadChallenge as issueChallenge, verifyNftUploadProof } from "./nft-upload-auth.server";

const TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};
const MAX = 5 * 1024 * 1024;
const UPLOAD_LIMITS = { perCaller: 10, global: 200 } as const;
const ORPHAN_MS = 48 * 60 * 60 * 1000;
const id = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(9)),
    (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32],
  ).join("");

async function uploadAllowed(request: Request): Promise<boolean> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("ai_allow", {
      p_kind: "nft-upload",
      p_caller: await callerBucket(request),
      p_per_caller_limit: UPLOAD_LIMITS.perCaller,
      p_daily_limit: UPLOAD_LIMITS.global,
    });
    if (error) {
      console.error("[nft-upload] counter unavailable:", error.message);
      return false;
    }
    return data !== false;
  } catch (e) {
    console.error("[nft-upload] counter unavailable:", (e as Error).message);
    return false;
  }
}

type PendingRecord = { createdAt: number; image: string; metadata: string; confirmed: boolean };

async function cleanupOrphanUploads() {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const listed = await supabaseAdmin.storage.from("nft").list("", { limit: 1000 });
    if (listed.error || !listed.data) return;
    const cutoff = Date.now() - ORPHAN_MS;
    for (const object of listed.data) {
      if (!object.name.startsWith("pending-") || !object.name.endsWith(".json")) continue;
      const downloaded = await supabaseAdmin.storage.from("nft").download(object.name);
      if (downloaded.error || !downloaded.data) continue;
      let record: PendingRecord | null = null;
      try {
        record = JSON.parse(await downloaded.data.text()) as PendingRecord;
      } catch {
        record = null;
      }
      if (!record || record.confirmed || record.createdAt > cutoff) continue;
      await supabaseAdmin.storage.from("nft").remove([record.image, record.metadata, object.name]);
    }
  } catch (e) {
    console.error("[nft-upload] orphan cleanup skipped:", (e as Error).message);
  }
}

export const issueNftUploadChallenge = createServerFn({ method: "POST" })
  .inputValidator((d: { accountId: string }) => {
    if (typeof d.accountId !== "string") throw new Error("Connect a numbered Hedera account before uploading.");
    return { accountId: d.accountId.trim() };
  })
  .handler(async ({ data }) => issueChallenge(data.accountId));

/** Stores an NFT picture and its metadata JSON; returns short permanent links. */
export const uploadNftMedia = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      image: string;
      type: string;
      name: string;
      description: string;
      origin: string;
      accountId: string;
      challenge: string;
      signature: string;
    }) => {
      if (!TYPES[d.type]) throw new Error("Use a PNG, JPG, WEBP or GIF picture.");
      if (typeof d.image !== "string" || d.image.length > MAX * 1.4)
        throw new Error("Picture must be under 5 MB.");
      return {
        ...d,
        name: String(d.name).slice(0, 100),
        description: String(d.description).slice(0, 500),
      };
    },
  )
  .handler(async ({ data }) => {
    const request = getRequest();
    await verifyNftUploadProof({
      accountId: data.accountId,
      challenge: data.challenge,
      signature: data.signature,
    });
    if (!(await uploadAllowed(request)))
      throw new Error("Today's picture upload limit has been reached. Please try again tomorrow.");
    await cleanupOrphanUploads();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const bytes = Uint8Array.from(atob(data.image), (c) => c.charCodeAt(0));
    if (bytes.length > MAX) throw new Error("Picture must be under 5 MB.");
    const detected = detectNftImageType(bytes);
    if (!detected || detected !== data.type)
      throw new Error("Use a PNG, JPG, WEBP or GIF picture.");
    const imgName = `${id()}.${TYPES[detected]}`;
    const up = await supabaseAdmin.storage
      .from("nft")
      .upload(imgName, bytes, { contentType: detected });
    if (up.error) throw new Error("Picture upload failed");
    const image = `${CANONICAL_ORIGIN}/api/public/nft/${imgName}`;
    const meta = {
      name: data.name,
      description: data.description,
      image,
      type: detected,
      format: "HIP412@2.0.0",
    };
    const metaName = `${id()}.json`;
    const up2 = await supabaseAdmin.storage
      .from("nft")
      .upload(metaName, JSON.stringify(meta), { contentType: "application/json" });
    if (up2.error) throw new Error("Details upload failed");
    const pending: PendingRecord = {
      createdAt: Date.now(),
      image: imgName,
      metadata: metaName,
      confirmed: false,
    };
    await supabaseAdmin.storage
      .from("nft")
      .upload(`pending-${imgName}.json`, JSON.stringify(pending), { contentType: "application/json" });
    return { image, metadata: `${CANONICAL_ORIGIN}/api/public/nft/${metaName}`, imageFile: imgName };
  });

export const confirmNftMedia = createServerFn({ method: "POST" })
  .inputValidator(
    (d: { accountId: string; challenge: string; signature: string; imageFile: string }) => {
      if (!/^[a-z0-9]{9}\.(png|jpg|webp|gif)$/.test(d.imageFile)) throw new Error("Unknown upload.");
      return d;
    },
  )
  .handler(async ({ data }) => {
    await verifyNftUploadProof({
      accountId: data.accountId,
      challenge: data.challenge,
      signature: data.signature,
    });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const pendingName = `pending-${data.imageFile}.json`;
    const downloaded = await supabaseAdmin.storage.from("nft").download(pendingName);
    if (downloaded.error || !downloaded.data) return { ok: true };
    const record = JSON.parse(await downloaded.data.text()) as PendingRecord;
    record.confirmed = true;
    await supabaseAdmin.storage
      .from("nft")
      .upload(pendingName, JSON.stringify(record), { contentType: "application/json", upsert: true });
    return { ok: true };
  });

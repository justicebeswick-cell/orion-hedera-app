import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { CANONICAL_ORIGIN } from "./payment-links";
import { callerBucket } from "./client-ip";
import { detectNftImageType } from "./nft-media";

const TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};
const MAX = 5 * 1024 * 1024;
const UPLOAD_LIMITS = { perCaller: 10, global: 200 } as const;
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

/** Stores an NFT picture and its metadata JSON; returns short permanent links. */
export const uploadNftMedia = createServerFn({ method: "POST" })
  .inputValidator(
    (d: { image: string; type: string; name: string; description: string; origin: string }) => {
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
    if (!(await uploadAllowed(request)))
      throw new Error("Today's picture upload limit has been reached. Please try again tomorrow.");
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
    return { image, metadata: `${CANONICAL_ORIGIN}/api/public/nft/${metaName}` };
  });

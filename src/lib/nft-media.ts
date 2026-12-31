const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const GIF87 = [0x47, 0x49, 0x46, 0x38, 0x37, 0x61];
const GIF89 = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];

function startsWith(bytes: Uint8Array, magic: number[]): boolean {
  return magic.every((value, index) => bytes[index] === value);
}

/** Detect a real PNG, JPEG, GIF or WEBP from magic bytes, ignoring the claimed MIME type. */
export function detectNftImageType(
  bytes: Uint8Array,
): "image/png" | "image/jpeg" | "image/gif" | "image/webp" | null {
  if (bytes.length >= 8 && startsWith(bytes, PNG)) return "image/png";
  if (bytes.length >= 3 && startsWith(bytes, JPEG)) return "image/jpeg";
  if (bytes.length >= 6 && (startsWith(bytes, GIF87) || startsWith(bytes, GIF89)))
    return "image/gif";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
    return "image/webp";
  return null;
}

/** Unwrap older public multipart artwork without interpreting any HTML or script. */
export function unwrapNftImage(bytes: Uint8Array): { bytes: Uint8Array; type: string } | null {
  const header = new TextDecoder().decode(bytes.slice(0, 4096));
  if (!header.startsWith("--")) return null;
  const boundary = header.split(/\r?\n/, 1)[0];
  const inline = header.indexOf("content-disposition: inline");
  if (!boundary || inline < 0) return null;
  const separator = /\r?\n\r?\n/.exec(header.slice(inline));
  if (!separator) return null;
  const start = inline + (separator.index ?? 0) + separator[0].length;
  const marker = new TextEncoder().encode(boundary);
  let end = bytes.length;
  for (let i = start; i <= bytes.length - marker.length; i++) {
    if (bytes[i - 1] === 10 && marker.every((value, j) => bytes[i + j] === value)) {
      end = i - 1;
      if (bytes[end - 1] === 13) end--;
      break;
    }
  }
  const payload = bytes.slice(start, end);
  const type = detectNftImageType(payload);
  return type ? { bytes: payload, type } : null;
}

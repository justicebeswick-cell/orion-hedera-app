/** Copies a secret and clears it from the clipboard after 45 seconds if unchanged. */
export async function copySensitive(text: string, ms = 45000) {
  await navigator.clipboard.writeText(text);
  setTimeout(async () => {
    try { if ((await navigator.clipboard.readText()) === text) await navigator.clipboard.writeText(""); }
    catch { try { await navigator.clipboard.writeText(""); } catch { /* unsupported */ } }
  }, ms);
}

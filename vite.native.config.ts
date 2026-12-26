import { defineConfig, type Plugin } from "vite";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

/** Download existing project CDN pointers into emitted native assets, never into source control. */
function bundledNativeMedia(): Plugin {
  const downloads = new Map<string, Promise<Uint8Array>>();
  return { name: "bundle-native-media", enforce: "pre", async load(id) {
    if (!id.endsWith(".asset.json")) return null;
    const pointer = JSON.parse(await readFile(id, "utf8")) as { url: string };
    let download = downloads.get(pointer.url);
    if (!download) {
      download = fetch(pointer.url).then(async (response) => {
        if (!response.ok) throw new Error(`Native artwork download failed: ${basename(id)}`);
        return new Uint8Array(await response.arrayBuffer());
      });
      downloads.set(pointer.url, download);
    }
    const ref = this.emitFile({ type: "asset", name: basename(id).replace(/\.asset\.json$/, ""), source: await download });
    return `export default { ...${JSON.stringify(pointer)}, url: import.meta.ROLLUP_FILE_URL_${ref} };`;
  } };
}

// Independent native build: the live web/SSR vite.config.ts is intentionally untouched.
export default defineConfig({
  plugins: [
    bundledNativeMedia(),
    { name: "native-browser-only-sdks", enforce: "pre", resolveId(id, _importer, opts) {
      if ((opts?.ssr || (this.environment?.name && this.environment.name !== "client")) && /^@(hashgraph|hiero-ledger|walletconnect|reown)\//.test(id)) return "\0native-sdk-stub";
      return null;
    }, load(id) { return id === "\0native-sdk-stub" ? "export default {};" : null; } },
    tanstackStart({ spa: { enabled: true, prerender: { outputPath: "/index.html" } }, prerender: { autoStaticPathsDiscovery: false } }),
    tsconfigPaths(), tailwindcss(), react(),
  ],
  build: { outDir: ".native-build" },
  environments: { client: { build: { outDir: ".native-build/client" } }, server: { build: { outDir: ".native-build/server" } } },
});

import { defineConfig, type Plugin } from "vite";
import { readFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

/** Download existing project CDN pointers into emitted native assets, never into source control. */
function bundledNativeMedia(): Plugin {
  const downloads = new Map<string, Promise<Uint8Array>>();
  return { name: "bundle-native-media", enforce: "pre", async resolveId(source, importer) {
    if (!source.endsWith(".asset.json")) return null;
    const path = source.startsWith("@/") ? resolve("src", source.slice(2)) : resolve(importer ? dirname(importer) : process.cwd(), source);
    return `\0native-media:${path}.js`;
  }, async load(id) {
    if (!id.startsWith("\0native-media:")) return null;
    const path = id.slice("\0native-media:".length, -3);
    const pointer = JSON.parse(await readFile(path, "utf8")) as { url: string };
    let download = downloads.get(pointer.url);
    if (!download) {
      download = (async () => {
        // Local public artwork ships with the repo; CDN pointers still download.
        if (pointer.url.startsWith("/") && !pointer.url.startsWith("/__l5e/")) {
          return new Uint8Array(await readFile(resolve("public", pointer.url.slice(1))));
        }
        const response = await fetch(new URL(pointer.url, "https://orion-hedera.app"));
        if (!response.ok) throw new Error(`Native artwork download failed: ${basename(path)}`);
        return new Uint8Array(await response.arrayBuffer());
      })();
      downloads.set(pointer.url, download);
    }
    const ref = this.emitFile({ type: "asset", name: basename(path).replace(/\.asset\.json$/, ""), source: await download });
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

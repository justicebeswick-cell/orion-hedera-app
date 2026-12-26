import { cp, mkdir, readFile, rm, stat } from "node:fs/promises";
// Only client assets enter the installed app; server bundles/secrets are never packaged.
const client = ".native-build/client";
const candidates = [`${client}/index.html`, `${client}/index.html/index.html`, `${client}/_shell/index.html`];
let shell: string | undefined;
for (const path of candidates) { try { if ((await stat(path)).isFile()) { shell = await readFile(path, "utf8"); break; } } catch {} }
if (!shell || !shell.includes("<html")) throw new Error("Native SPA shell was not generated.");
await rm("dist-native", { recursive: true, force: true });
await mkdir("dist-native", { recursive: true });
await cp(client, "dist-native", { recursive: true });
const { writeFile } = await import("node:fs/promises");
if ((await stat("dist-native/index.html").catch(() => null))?.isDirectory()) await rm("dist-native/index.html", { recursive: true });
await writeFile("dist-native/index.html", shell);
await rm(".native-build", { recursive: true, force: true });
console.log("Native client SPA packaged in dist-native/index.html; no server bundle included.");

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { themeIconPaths } from "@/lib/themed-icon";

it("uses permanent refined artwork URLs for Chrome shortcut installation", () => {
  expect(themeIconPaths("blue", [0, 93, 209])).toEqual({
    manifest: "/orion-refined/manifest-v74.webmanifest",
    apple: "/theme-icons/v74/default-180.png",
    favicon: "/theme-icons/v74/default-64.png",
  });
});

it("keeps the approved Orion icon across every preset", () => {
  for (const theme of ["dark", "moonlight", "royal", "amethyst", "lavender", "plum", "blue"]) {
    expect(themeIconPaths(theme, [255, 0, 0]).manifest).toBe("/orion-refined/manifest-v74.webmanifest");
  }
});

it("uses the same approved icon in light and dark themes", () => {
  expect(themeIconPaths("default", [137, 68, 230])).toEqual({
    manifest: "/orion-refined/manifest-v74.webmanifest",
    apple: "/theme-icons/v74/default-180.png",
    favicon: "/theme-icons/v74/default-64.png",
  });
  expect(themeIconPaths("dark", [122, 31, 218])).toEqual(themeIconPaths("default", [137, 68, 230]));
});

it("keeps custom app accents from changing the approved icon", () => {
  expect(themeIconPaths("custom", [255, 0, 0])).toEqual(themeIconPaths("custom", [0, 0, 255]));
});

it("serves the selected logo mark from files the browser can fetch", () => {
  const manifest = JSON.parse(
    readFileSync(resolve("public/orion-refined/manifest-v74.webmanifest"), "utf8"),
  ) as { icons: { src: string }[] };
  expect(manifest.icons.map((i) => i.src)).toEqual([
    "/theme-icons/v74/splash-1024.png",
    "/theme-icons/v74/splash-192.png",
    "/theme-icons/v74/splash-512.png",
    "/theme-icons/v74/default-192-maskable.png",
    "/theme-icons/v74/default-512-maskable.png",
  ]);
  for (const icon of manifest.icons) {
    expect(existsSync(resolve("public", icon.src.replace(/^\//, ""))), icon.src).toBe(true);
  }
  for (const file of ["default-64.png", "default-180.png"]) {
    expect(existsSync(resolve("public/theme-icons/v74", file)), file).toBe(true);
  }
  expect(existsSync(resolve("ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"))).toBe(true);
});

it("keeps installed manifests on the v74 artwork with unrestricted orientation", () => {
  for (const file of ["public/manifest.webmanifest", "public/orion-refined/manifest-v74.webmanifest"]) {
    const manifest = JSON.parse(readFileSync(resolve(file), "utf8")) as {
      orientation: string;
      icons: { src: string }[];
    };
    expect(manifest.orientation).toBe("any");
    expect(manifest.icons.every((icon) => icon.src.includes("/theme-icons/v74/"))).toBe(true);
  }
});


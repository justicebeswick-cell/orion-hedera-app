import { afterEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({ enabled: false }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.enabled } }));

import { getLag } from "@/lib/hedera";

afterEach(() => {
  native.enabled = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("native mirror freshness", () => {
  it("uses hosted HTTP time when the installed app cannot read a local Date header", async () => {
    native.enabled = true;
    const fetcher = vi.fn(async (url: string) => {
      if (String(url).includes("/api/v1/blocks")) {
        return Response.json({ blocks: [{ timestamp: { to: "1700000000.000000000" } }] });
      }
      if (String(url).includes("/api/mirror-clock")) {
        return Response.json({ now: 1_700_000_003_000 });
      }
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal("fetch", fetcher);
    await expect(getLag()).resolves.toBe(3);
    expect(fetcher.mock.calls.some((call) => String(call[0]).includes("/api/mirror-clock"))).toBe(
      true,
    );
    expect(
      fetcher.mock.calls.some(
        (call) => String(call[0]).includes("mirror-clock=") && String(call[0]).startsWith("/?"),
      ),
    ).toBe(false);
  });
});

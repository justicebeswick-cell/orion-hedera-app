import { afterEach, describe, expect, it, vi } from "vitest";
import { getRouter } from "@/router";
afterEach(() => vi.unstubAllEnvs());
describe("Native prerender query timers do not keep the build open", () => {
  it("Disables query garbage-collection timers only during prerendering", () => {
    vi.stubEnv("TSS_PRERENDERING", "true");
    expect(getRouter().options.context?.queryClient.getDefaultOptions().queries?.gcTime).toBe(Infinity);
  });
  it("Preserves the normal wallet query cache lifetime outside prerendering", () => {
    vi.stubEnv("TSS_PRERENDERING", "false");
    expect(getRouter().options.context?.queryClient.getDefaultOptions().queries?.gcTime).toBe(30 * 60_000);
  });
});

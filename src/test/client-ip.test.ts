import { describe, expect, it } from "vitest";
import { clientIp } from "@/lib/client-ip";

describe("rate-limit caller identity", () => {
  it("prefers Cloudflare's connecting IP over a spoofed forwarded header", () => {
    const request = new Request("https://orion-hedera.app/api/ask", {
      headers: {
        "cf-connecting-ip": "198.51.100.9",
        "x-forwarded-for": "203.0.113.7, 198.51.100.9",
      },
    });
    expect(clientIp(request)).toBe("198.51.100.9");
  });

  it("uses one shared bucket when Cloudflare's connecting IP is absent", () => {
    const request = new Request("https://orion-hedera.app/api/ask", {
      headers: {
        "x-real-ip": "192.0.2.10",
        "x-forwarded-for": "203.0.113.7, 192.0.2.10",
      },
    });
    expect(clientIp(request)).toBe("shared");
  });
});

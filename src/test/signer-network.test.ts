import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("signing follows the configured Hedera network", () => {
  it("does not hardcode Client.forMainnet in signer or swap execution", () => {
    for (const file of ["src/lib/signer.ts", "src/lib/swap.ts"]) {
      const source = readFileSync(resolve(file), "utf8");
      expect(source, file).not.toContain("Client.forMainnet()");
      expect(source, file).toContain("createHederaClient");
    }
  });
});

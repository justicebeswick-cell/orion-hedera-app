import { describe, expect, it } from "vitest";
import { createHederaClient, IS_TESTNET } from "@/lib/network";

describe("signing follows the configured Hedera network", () => {
  it("asks the SDK for the active network client", () => {
    const sdk = {
      Client: {
        forMainnet: () => "mainnet-client",
        forTestnet: () => "testnet-client",
      },
    };
    expect(createHederaClient(sdk)).toBe(IS_TESTNET ? "testnet-client" : "mainnet-client");
  });
});

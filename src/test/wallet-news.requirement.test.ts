import { describe, expect, it } from "vitest";
import { newsFor } from "@/lib/wallet-news";

const HOUR = 3_600_000;

describe("Wallet news tells the owner how much their HBAR is up or down", () => {
  it("An owner with 100 HBAR is told it is up 10% when the price rises from $0.10 to $0.11", () => {
    const item = newsFor({ price: 0.1, at: 0 }, 0.11, 100, 4 * HOUR, 4);
    expect(item?.direction).toBe("up");
    expect(item?.title).toBe("Your HBAR is up 10.0%");
    expect(item?.body).toContain("$11.00");
    expect(item?.body).toContain("+$1.00");
  });
  it("An owner with 100 HBAR is told it is down 5% when the price falls from $0.10 to $0.095", () => {
    const item = newsFor({ price: 0.1, at: 0 }, 0.095, 100, 4 * HOUR, 4);
    expect(item?.direction).toBe("down");
    expect(item?.title).toBe("Your HBAR is down 5.00%");
    expect(item?.body).toContain("−$0.50");
  });
  it("An owner is not told anything before the chosen interval has passed", () => {
    expect(newsFor({ price: 0.1, at: 0 }, 0.2, 100, 4 * HOUR - 1, 4)).toBeNull();
  });
  it("An owner with no HBAR or no earlier reading gets no update", () => {
    expect(newsFor({ price: 0.1, at: 0 }, 0.2, 0, 5 * HOUR, 4)).toBeNull();
    expect(newsFor(null, 0.2, 100, 5 * HOUR, 4)).toBeNull();
  });
});

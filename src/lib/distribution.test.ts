import { beforeEach, describe, expect, it } from "vitest";
import {
  buildPaymentRequestUrl,
  buildShareText,
  parsePaymentRequest,
} from "./payment-links";
import {
  clearAnalyticsEvents,
  isAnalyticsOptedOut,
  readAnalyticsEvents,
  setAnalyticsOptOut,
  trackEvent,
} from "./analytics";

describe("Phase 8 payment links and deep-link parsing", () => {
  it("builds a shareable Orion payment link with recipient, amount, and note", () => {
    const url = buildPaymentRequestUrl(
      { to: "0.0.12345", amount: "25.5", memo: "Coffee" },
      "https://orion-hedera.app",
    );
    expect(url).toBe("https://orion-hedera.app/vault?section=send&to=0.0.12345&amount=25.5&memo=Coffee");
  });

  it("parses an Orion payment link back into recipient, amount, and memo", () => {
    const parsed = parsePaymentRequest(
      "https://orion-hedera.app/vault?section=send&to=0.0.54321&amount=10&memo=Rent",
    );
    expect(parsed).toEqual({ to: "0.0.54321", amount: "10", memo: "Rent" });
  });

  it("parses web+hedera: and hedera: protocol URIs", () => {
    expect(parsePaymentRequest("web+hedera:0.0.999?amount=4.25&memo=Split")).toEqual({
      to: "0.0.999",
      amount: "4.25",
      memo: "Split",
    });
    expect(parsePaymentRequest("hedera:0.0.888?amount=0&memo=IgnoredZero")).toEqual({
      to: "0.0.888",
      memo: "IgnoredZero",
    });
  });

  it("rejects invalid addresses when building a payment link", () => {
    expect(() => buildPaymentRequestUrl({ to: "not-an-address" })).toThrow();
  });

  it("formats share text with amount and note", () => {
    const url = "https://orion-hedera.app/vault?section=send&to=0.0.12345&amount=12";
    expect(buildShareText({ to: "0.0.12345", amount: "12" }, url)).toContain("Requesting 12 HBAR");
  });
});

describe("Phase 8 privacy-respecting product analytics", () => {
  beforeEach(() => {
    localStorage.clear();
    clearAnalyticsEvents();
    setAnalyticsOptOut(false);
  });

  it("records allowed non-sensitive product events when enabled", () => {
    expect(trackEvent("feature_receive_shared")).toBe(true);
    const events = readAnalyticsEvents();
    expect(events).toHaveLength(1);
    expect(events[0]?.event).toBe("feature_receive_shared");
  });

  it("respects opt-out and records nothing when disabled", () => {
    setAnalyticsOptOut(true);
    expect(isAnalyticsOptedOut()).toBe(true);
    expect(trackEvent("feature_send_opened")).toBe(false);
    expect(readAnalyticsEvents()).toHaveLength(0);
  });

  it("strips any step value that looks like a Hedera account ID or EVM address", () => {
    trackEvent("onboarding_step_completed", "0.0.12345");
    trackEvent("onboarding_step_completed", "0x1234567890abcdef1234567890abcdef12345678");
    trackEvent("onboarding_step_completed", "step_2");
    const events = readAnalyticsEvents();
    expect(events[0]?.step).toBeUndefined();
    expect(events[1]?.step).toBeUndefined();
    expect(events[2]?.step).toBe("step_2");
  });
});
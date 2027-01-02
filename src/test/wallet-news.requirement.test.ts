import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { WalletNews, WalletNewsSettings } from "@/components/wallet-news";

describe("Orion does not show wallet price alerts", () => {
  it("An owner with previously enabled price alerts gets no alert screen or settings controls", () => {
    localStorage.setItem("orion.news", JSON.stringify({ enabled: true, system: true, everyHours: 1 }));
    const alerts = render(WalletNews());
    const settings = render(WalletNewsSettings());
    expect(alerts.container).toBeEmptyDOMElement();
    expect(settings.container).toBeEmptyDOMElement();
    alerts.unmount(); settings.unmount(); localStorage.removeItem("orion.news");
  });
});

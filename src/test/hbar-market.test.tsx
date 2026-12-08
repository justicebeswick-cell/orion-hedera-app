import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HbarMarket } from "@/components/hbar-market";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Market timeframe price extremes", () => {
  it("Shows candle highs and lows and updates them when the timeframe changes", async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => url.includes("interval=1m&")
        ? [[1000, "0.05", "0.057", "0.049", "0.051"], [2000, "0.051", "0.055", "0.048", "0.052"]]
        : [[1000, "0.05", "0.064", "0.043", "0.051"], [2000, "0.051", "0.062", "0.045", "0.052"]],
    }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(<QueryClientProvider client={client}><HbarMarket /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByLabelText("Timeframe high")).toHaveTextContent("$0.0640"));
    expect(screen.getByLabelText("Timeframe low")).toHaveTextContent("$0.0430");
    fireEvent.click(screen.getByRole("tab", { name: "1H" }));
    await waitFor(() => expect(screen.getByLabelText("Timeframe high")).toHaveTextContent("$0.0570"));
    expect(screen.getByLabelText("Timeframe low")).toHaveTextContent("$0.0480");
    client.clear();
  });
});
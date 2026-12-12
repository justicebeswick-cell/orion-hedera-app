import { createFileRoute } from "@tanstack/react-router";
import { CrossChain } from "@/components/cross-chain";

export const Route = createFileRoute("/cross-chain")({
  head: () => ({
    meta: [
      { title: "Cross Chain — Orion" },
      { name: "description", content: "Explore isolated CLPR testnet tools and Orion’s cross-chain mainnet readiness." },
      { property: "og:title", content: "Cross Chain — Orion" },
      { property: "og:description", content: "Explore isolated CLPR testnet tools and Orion’s cross-chain mainnet readiness." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CrossChain,
});
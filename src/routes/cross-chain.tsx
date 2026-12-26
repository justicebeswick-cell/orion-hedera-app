import { CROSS_CHAIN_ENABLED } from "@/lib/feature-flags";
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/cross-chain")({
  beforeLoad: () => {
    throw redirect({ to: "/vault", search: { section: CROSS_CHAIN_ENABLED ? "cross-chain" : "send" }, replace: true });
  },
  head: () => ({
    meta: [
      { title: "Cross Chain — Orion" },
      { name: "description", content: "Plan isolated CLPR testnet routes inside Orion’s Vault. Mainnet routing remains disabled." },
      { property: "og:title", content: "Cross Chain — Orion" },
      { property: "og:description", content: "Plan isolated CLPR testnet routes inside Orion’s Vault. Mainnet routing remains disabled." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

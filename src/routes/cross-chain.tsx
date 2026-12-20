import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/cross-chain")({
  beforeLoad: () => {
    throw redirect({ to: "/vault", search: { section: "cross-chain" }, replace: true });
  },
  head: () => ({
    meta: [
      { title: "Cross Chain — ORIUM" },
      { name: "description", content: "Plan isolated CLPR testnet routes inside ORIUM’s Vault. Mainnet routing remains disabled." },
      { property: "og:title", content: "Cross Chain — ORIUM" },
      { property: "og:description", content: "Plan isolated CLPR testnet routes inside ORIUM’s Vault. Mainnet routing remains disabled." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

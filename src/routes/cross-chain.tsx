import { createFileRoute } from "@tanstack/react-router";
import { CrossChain } from "@/components/cross-chain";

export const Route = createFileRoute("/cross-chain")({
  validateSearch: (s: Record<string, unknown>): { view?: string } => typeof s["view"] === "string" ? { view: s["view"] } : {},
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
  component: CrossChainPage,
});

function CrossChainPage() {
  const { view } = Route.useSearch();
  const navigate = Route.useNavigate();
  return <CrossChain view={view ?? "routes"} onView={(view) => navigate({ search: { view } })} />;
}
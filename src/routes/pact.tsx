import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/aurion";
import { PactPanel } from "@/components/pact-panel";

export const Route = createFileRoute("/pact")({
  head: () => ({
    meta: [
      { title: "Pact — Orion" },
      { name: "description", content: "Write a plain-English payment agreement and attach a permanent proof record to your HBAR transfer." },
      { property: "og:title", content: "Pact — Orion" },
      { property: "og:description", content: "Attach a permanent proof of your agreement to an HBAR payment." },
      { property: "og:url", content: "https://orion-hedera.app/pact" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://orion-hedera.app/pact" }],
  }),
  component: Pact,
});

function Pact() { return <Shell title="Pact"><PactPanel /></Shell>; }

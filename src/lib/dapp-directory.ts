// Hedera apps Orion lists under Discover. Every address here was opened and checked before being added;
// logos are the apps' own artwork stored with the project, so browsing the list contacts no outside site.
import altlantis from "@/assets/app-logos/altlantis.png.asset.json";
import bonzo from "@/assets/app-logos/bonzo.png.asset.json";
import dovu from "@/assets/app-logos/dovu.svg.asset.json";
import earthlings from "@/assets/app-logos/earthlings.svg.asset.json";
import eta from "@/assets/app-logos/eta.png.asset.json";
import fomox from "@/assets/app-logos/fomox.png.asset.json";
import hashscan from "@/assets/app-logos/hashscan.png.asset.json";
import headstarter from "@/assets/app-logos/headstarter.png.asset.json";
import heliswap from "@/assets/app-logos/heliswap.svg.asset.json";
import hsuite from "@/assets/app-logos/hsuite.svg.asset.json";
import lambdaplex from "@/assets/app-logos/lambdaplex.png.asset.json";
import lazy from "@/assets/app-logos/lazy.png.asset.json";
import memejob from "@/assets/app-logos/memejob.png.asset.json";
import monkeys from "@/assets/app-logos/monkeys.png.asset.json";
import pangolin from "@/assets/app-logos/pangolin.png.asset.json";
import saucerswap from "@/assets/app-logos/saucerswap.png.asset.json";
import sentx from "@/assets/app-logos/sentx.png.asset.json";

export const DAPP_CATEGORIES = ["Exchanges", "NFT markets", "Lending", "Launchpads", "Communities", "Games", "Tools"] as const;
export type DappCategory = (typeof DAPP_CATEGORIES)[number];
export type Dapp = { name: string; url: string; blurb: string; category: DappCategory; logo: string };

export const DAPPS: Dapp[] = [
  { name: "SaucerSwap", url: "https://www.saucerswap.finance", blurb: "The Hedera-native exchange for swapping tokens and earning on pools.", category: "Exchanges", logo: saucerswap.url },
  { name: "Eta Finance", url: "https://eta.finance", blurb: "Finds the best swap price across Hedera exchanges and bridges USDC.", category: "Exchanges", logo: eta.url },
  { name: "HeliSwap", url: "https://app.heliswap.io", blurb: "Swap tokens and farm rewards on Hedera.", category: "Exchanges", logo: heliswap.url },
  { name: "Lambdaplex", url: "https://www.lambdaplex.io", blurb: "Order-book trading on Hedera with limit orders.", category: "Exchanges", logo: lambdaplex.url },
  { name: "Pangolin", url: "https://www.pangolin.exchange", blurb: "Multichain exchange that also trades on Hedera.", category: "Exchanges", logo: pangolin.url },
  { name: "memejob", url: "https://memejob.fun", blurb: "Launch and trade instantly tradeable coins.", category: "Exchanges", logo: memejob.url },
  { name: "SentX", url: "https://sentx.io", blurb: "The leading Hedera NFT marketplace and launchpad.", category: "NFT markets", logo: sentx.url },
  { name: "Altlantis", url: "https://www.altlantis.io", blurb: "NFT marketplace, launchpad and rewards hub.", category: "NFT markets", logo: altlantis.url },
  { name: "Bonzo Finance", url: "https://app.bonzo.finance", blurb: "Lend, borrow and earn on your Hedera tokens.", category: "Lending", logo: bonzo.url },
  { name: "HeadStarter", url: "https://headstarter.org", blurb: "Launchpad for new projects in the Hedera ecosystem.", category: "Launchpads", logo: headstarter.url },
  { name: "Lazy Superheroes", url: "https://www.lazysuperheroes.com", blurb: "Stake, farm and trade with the Lazy Superheroes community.", category: "Communities", logo: lazy.url },
  { name: "Hedera Monkeys", url: "https://hederamonkeys.com", blurb: "Earn daily rewards by staking your Hedera Monkeys.", category: "Communities", logo: monkeys.url },
  { name: "FOMOx", url: "https://fomox.io", blurb: "Crypto games, wallet analytics and tools in one hub.", category: "Games", logo: fomox.url },
  { name: "Earthlings", url: "https://earthlings.land", blurb: "Open-world game built on Hedera.", category: "Games", logo: earthlings.url },
  { name: "HashScan", url: "https://hashscan.io", blurb: "Look up any Hedera account, token or transaction.", category: "Tools", logo: hashscan.url },
  { name: "HSuite", url: "https://hsuite.app", blurb: "Building blocks and tools for Hedera projects.", category: "Tools", logo: hsuite.url },
  { name: "DOVU", url: "https://dovu.earth", blurb: "Carbon credits issued and tracked on Hedera.", category: "Tools", logo: dovu.url },
];

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
/** Same app, whatever page of it was saved. */
export const sameApp = (a: string, b: string) => !!host(a) && host(a) === host(b);
export const dappFor = (url: string) => DAPPS.find((app) => sameApp(app.url, url)) ?? null;
export const appHost = host;

const HISTORY = "orion.dapp-history";
export type Visit = { name: string; url: string };
export function readVisits(): Visit[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(HISTORY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((row): row is Visit => !!row && typeof row.name === "string" && typeof row.url === "string" && /^https:\/\//.test(row.url)).slice(0, 8) : [];
  } catch { return []; }
}
/** Remembers the last few apps opened, newest first, on this device only. */
export function recordVisit(visit: Visit): Visit[] {
  const next = [visit, ...readVisits().filter((row) => !sameApp(row.url, visit.url))].slice(0, 8);
  try { localStorage.setItem(HISTORY, JSON.stringify(next)); } catch { /* storage full or blocked */ }
  return next;
}
export function clearVisits() { try { localStorage.removeItem(HISTORY); } catch { /* nothing to clear */ } }

<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## AURION decisions
- Capacitor packages the separate TanStack SPA build from vite.native.config.ts into dist-native with local artwork; never change the web vite.config.ts for native packaging. Native API/RPC requests use the shared api-base helper and exact-origin CORS while keeping bearer authorization and web CSRF checks; external sites stay outside the bridge.
- Document paints full-bleed black and body owns the four safe-area insets; in-flow shells add only gutters, while fixed docks/overlays add their own insets. Capacitor uses contentInset never and black webview backing so CSS owns clearance. Scope tab-bar blur and bottom clearance to the real dock, not substring-matched tabs/navigation, to avoid restyling unrelated elements. Keep article/modal widths internal and manifest-only installability without app-shell service workers.
- Public company and legal pages use a shared browser-safe PublicSite shell and route-specific metadata; keep the wallet first screen unchanged and unapproved legal disclosures explicitly in draft state.
- Cards/docks share glass tokens. PortfolioTracker records real observations even with charts hidden; charts read history with minute-candle detail for short views, never synthetic ticks.
- Native reward claims use a signed account update preserving staking settings; report payout from mirror staking_reward_transfers, never a successful receipt or net balance alone, because fees and unrelated transfers can obscure rewards.
- Hedera mainnet only; reads go through the public mirror node from the browser (no server needed for public chain data).
- The practice wallet (/demo, testnet-demo.ts) is the only testnet path: own throwaway key, mirror and client, never the keystore, so it cannot touch a real wallet.
- Mirror freshness checks the latest ingested block with unique supported timestamp-filter cache keys and HTTP response time (cache-busted same-origin HEAD fallback when CORS hides Date), never the device clock or last user transaction; this avoids cached or idle-network false lag alerts.
- HBAR sends explicitly opt into fresh EVM-alias funding; other transfers retain existing-account checks, and alias lookups enforce canonical account blocklists and confirmed receipts to avoid bypassing safeguards.
- Device keys remain AES-GCM encrypted with Argon2id and never reach the server, except the opt-in email backup: the existing encrypted backup file (separate validated backup passphrase, never the device-code blob) stored per verified email in wallet_email_links under owner-only RLS. Web uses localStorage; native uses non-synchronized ThisDeviceOnly SecureStorage with an in-memory cache behind WalletStorageGate. Verify both legacy encrypted copies before deletion and await storage mutations; preserve the biometric Swift plugin and revision-bound seals.
- WalletConnect signing uses @hiero-ledger/sdk classes (the version hedera-wallet-connect depends on); local-key signing uses @hashgraph/sdk. Mixing them fails type checks.
- AI activity answers: server route /api/ask fetches mirror-node data itself (never trusts client-supplied history) and streams via the Responses API.
- Biometric unlock seals only a verified code after saving the key, binds the local WebAuthn PRF seal to that encrypted wallet revision, and validates legacy seals before migration; this prevents stale or another wallet's code reaching signers without weakening device-local custody.
- Share approved loop artwork across screens/icons and full Orion lettering with unique masks; preserve reduced motion, hidden-page pausing and versioned icons.
- Initial loads/BFCache restores use LaunchScreen above docks; pause launch timing while hidden and restart the Ignition splash on restores. The logo video is the owner's swirl with the ignition ramp and halo baked in, starting from a pure-black first frame; the wordmark and tagline stay live layout.
- Manifest any-purpose icons use transparent launch artwork and maskable icons retain the installed tile; Android generates its own unavoidable pre-page splash, so it cannot be replaced by React.
- Vault keeps Embla sections mounted/inert; Assets combines tokens/NFTs with legacy section aliases to preserve drafts and entry links.
- Staking company images use the shared NodeLogo with first-party council artwork and verified brand assets stored as project CDN pointers; preserve SVG detail and native aspect ratios, with legacy assets/initials as fallback, avoiding third-party image requests in the wallet. Chain node records can carry older brand names, so node-logo.tsx maps them to the company's current name and artwork; keep that mapping the single source for displayed node names.
- Swaps route through SaucerSwap V1 via WHBAR; the token list comes from SaucerSwap's public pools API and quotes from mirror-node contract calls, so no server is needed. The service fee is a separate HBAR transfer sent after the swap succeeds, so the treasury never has to hold or add tokens.
- Swap preflight distinguishes mirror failures from missing associations, checks input balance, and requotes after prerequisite signatures while preserving the reviewed minimum output; this avoids stale execution without weakening price protection.
- Studio mode panels stay mounted while hidden to preserve drafts and active image generation during smooth tab navigation.
- Home asset/action links select Vault sections through validated search state; the deck keeps sections mounted to retain drafts and swipes.
- Unlock glass renders only a non-sensitive wallet silhouette, never the underlying routed pages, so transparency does not expose keys or interactive wallet controls.
- New device codes carry their length inside encrypted-wallet metadata; code rotation preserves the active account and saved blob and removes the stale biometric seal.
- Studio image results use the existing image stream and device-local image store with thread IDs; Chat can attach a generated image for discussion without changing model endpoints.
- AI Studio: chat streams from /api/studio (server fetches mirror data itself; draft_send only prepares a send, the user signs in-app) and images from /api/generate-image; chats, images and contacts live in localStorage so wallet data stays on the device.
- Hedera/WalletConnect SDKs are stubbed out of the server bundle in vite.config.ts; they crash the Worker at startup, so never use them server-side.
- Exchange prices use a shared read-only feed module behind /api/hbar-rates with no-store responses; manual and automatic refresh share one query, and unavailable markets never borrow another provider's rate.
- Exchange names and official destinations are paired in one browser-safe registry; keep rows in registry order during refresh to prevent moving click targets.
- Optional tap haptics use one root click listener and a browser-safe helper; this covers shared and legacy controls without double vibrations or blocking unsupported browsers.
- Brand-name displays use shared OrionName artwork with instance-unique SVG masks so lettering stays consistent without mask collisions.
- The welcome page uses Shell's optional hideBranding flag and shared logo/wordmark in its main content; other pages retain header branding and the app menu remains accessible.
- Swap amount presentation keeps grouping separate from raw decimal state and uses exact integer strings for Max, so display formatting never changes signed units.
- General and security display preferences are schema-validated and device-local; the root applies themes, currency conversion and inactivity locks, leaving signing checks unchanged. Custom colors are validated hex values applied only to a root CSS token; preset and custom palettes derive shared card/action colors while preserving brand artwork and readable text.
- The tab bar uses root data-dock and device-local preferences; phone-width screens always keep the bottom bar, and Auto may use the side rail only from tablet width up. Theme-color requests matching browser chrome, but system-area transparency remains host-controlled, never guaranteed by CSS.
- Dock previews use shared motion layout IDs; hover never navigates.

- Branding changes preserve domain, bundle IDs, local storage keys and keystore authenticated context to retain installed identity and existing wallet access.
- Public identity and verified links use public-profile.ts; null fields stay hidden and adding a company never finalizes legal drafts, preventing invented credentials.
- Recovery words of wallets created here are stored inside the keystore blob (`words`), encrypted with the same device-code key under their own AAD; saveKeystore takes them as an optional argument and code rotation must carry them over. Secrets are revealed only through SecretReveal (acknowledgements plus device code).
- Verified email uses Supabase Auth email links through the browser client (verified-email.ts), keyed by wallet public key so unfunded wallets can verify; it is hidden in the native app until emailed codes exist, because a link opens the browser, not the app.

- Signing receipt checks share a device-local unresolved-transaction ledger containing only public transaction IDs; this blocks duplicate retries while receipt status is unknown without changing wallet ciphertext.
- Signature review pins both its summary and executor when opened; this keeps refreshing quotes from changing the transaction the owner approved.
- The packaged app skips the cross-site check only when a cookie-free request carries a short-lived server-signed proof from /api/native-proof (added by api-base); a claimed Origin alone is never trusted, because anyone can send it.
- Published pages allow scripts only by a per-request nonce passed from the security-headers middleware to the router (router.tsx reads it from the global start context); editor previews and localhost keep inline scripts for their tooling, so never add inline event handlers or unstamped inline scripts.
- SentX reads go through sentxRead's shared edge cache and rarity lookups have a fixed per-request ceiling of new upstream requests; purchase checks are never cached, and no public server function may accept a free-form batch that fans out to SentX.

<div align="center">

<img src="public/orion-refined/orion-logo-v74.png" alt="Orion" width="120" />

# Orion

### Securely hold and earn on your HBAR, effortlessly.

A self-custody Hedera wallet with a refined everyday experience.<br />
Your assets. Your signatures. Your keys.

[**Open Orion**](https://orion-hedera.app) · [**Explore Studio**](https://orion-hedera.app/studio) · [**Try the practice wallet**](https://orion-hedera.app/demo)

**Hedera mainnet** · **Web & iOS packaging** · **Device-local signing**

</div>

---

## A wallet, thoughtfully composed

Orion brings HBAR, tokens, collectibles, staking and connected applications into one cohesive interface. Matte-glass surfaces, precise typography and fluid navigation keep the focus on the wallet—not the machinery behind it.

The website is available now. Native iOS packaging and TestFlight delivery are maintained in this repository; this is not a claim of App Store approval. Features described here reflect the current source, which may be newer than the installed app or published website.

## Inside Orion

| Space | Experience |
| :--- | :--- |
| **Home** | Portfolio value, historical performance, holdings, staking rewards and recent events. Send, Swap, Receive and Buy remain aligned across orientations. |
| **Vault** | HBAR and token transfers, receiving addresses and QR codes, NFT holdings, swaps, purchase-provider links, scheduled payments and transaction history. |
| **Stake** | Native Hedera staking, council-node selection, reward information and reviewed reward claims. |
| **Studio · NFTs** | SentX-powered Trending, Collections, New listings, Live, My listings and My offers, plus owned collectibles and an immersive holographic NFT viewer. |
| **Studio · DAPPS** | A curated application directory and wallet connection experience. |
| **Studio · Assistant** | A conversational assistant with model choices and image creation. Transaction drafts still require the wallet owner's separate approval and signature. |
| **Settings** | Account management, recovery-word reveal, encrypted backups, address book, display preferences and device security. |

### Collectibles, without the clutter

- A steady three-column marketplace with vertical browsing.
- Collection browsing, NFT status and HBAR listing prices.
- Real SentX rarity diamonds where the collection publishes rarity data.
- An interactive, full-screen holographic viewer with smooth pointer and supported phone-tilt movement.
- Wallet-specific listings and offers, with incoming-offer notices while Orion is open.
- Supported listing, delisting and buying flows use reviewed transactions signed by the owner.

Marketplace coverage depends on SentX's data and partner access. Offers, auctions and unsupported contract-collection trading may still require SentX. Missing upstream artwork or unpublished rarity cannot be guaranteed or fabricated. Live sections refresh periodically; they are not a promise of instantaneous delivery.

### Make it yours

Choose **Default**, **Lavender**, **Velvet Noir**, **Midnight Sapphire**, **Aurora Jade**, **Rosé Dusk**, **Ember Gold**, **Obsidian Pearl**, or a custom background and accent. Shared wallet styling, reduced-motion support and left-edge swipe-back keep the experience consistent.

Wallet price alerts are not part of the current experience.

## Your wallet, your authority

### Creation and recovery

New wallets offer **ECDSA** or **Ed25519** before key generation. Both use a fresh 24-word recovery phrase generated on the device.

- **ECDSA** is the default, with an EVM-compatible `0x` address. A supported first HBAR transfer can activate the new account.
- **Ed25519** is a native Hedera key without an EVM address. An existing funded Hedera account must create an account using the new public key; an ordinary exchange withdrawal cannot activate it.
- Choosing a type creates a new wallet. It does not rotate an existing funded account's key.
- Recovery words are available in **Settings → Accounts** behind warnings and device-code approval when the device has them. An existing wallet can add its matching recovery phrase; Orion does not invent words for a key imported without them.

Optional email recovery links a verified email to an encrypted wallet backup. The backup has its own recovery passphrase, separate from the everyday device code. Email verification alone cannot decrypt it, and Orion cannot reset that recovery passphrase.

**Current email status:** website confirmation-link recovery is implemented. Orion-branded confirmation and sign-in templates now include codes as well as links. Sending activation needs domain verification and publication; typed-code login and native iPhone email linking still need completion of the native flow. They are not yet advertised as available in the installed app.

### Protection by design

- Device keys use versioned **AES-256-GCM** encryption with **Argon2id** key derivation.
- The web wallet stores encrypted keys locally. Native iOS storage uses device-only secure storage.
- New device codes offer 6, 8 or 12 digits; biometric enrollment is optional on supported devices.
- Signing uses the wallet owner's code or biometric authorization and a transaction review.
- Optional email backup stores an already-encrypted backup, not an unencrypted key or recovery phrase.
- Receipt checks and unresolved-transaction handling help prevent blind retries.
- Published web requests use security headers and nonce-based script policies; packaged-app requests use a short-lived server-issued proof.

These are implementation details, not a guarantee of invulnerability, an independent audit certificate or financial protection. Keep a recoverable backup, protect your device, and review every transaction.

## A separate place to practise

[**The practice wallet**](https://orion-hedera.app/demo) is the only testnet experience. It generates a separate throwaway key, uses Hedera testnet and never loads the real wallet's keystore. Obtain free test HBAR through the faucet link, inspect activity, and review a practice transfer before sending.

The real wallet stays on **Hedera mainnet**. Test HBAR has no monetary value; the practice wallet is not a recovery copy of a real account.

## Integrations and fees

| Integration | Role |
| :--- | :--- |
| **Hedera** | Account, token, NFT, staking and transaction data; owner-signed network actions. |
| **SaucerSwap V1** | On-chain swap routing through WHBAR. |
| **SentX** | Marketplace data, rarity, activity, offers and supported prepared trade transactions. |
| **WalletConnect** | Supported connected-wallet and application signing flows. |
| **Lovable Cloud** | Authentication, optional encrypted email backups and app-owned server logic. |
| **Lovable AI Gateway** | Assistant and image-generation services. |

Swaps include a **0.5% Orion service fee in HBAR**, reviewed separately and sent after a successful trade. The trade and service-fee transfer are not atomic; a missing fee receipt does not mean the swap should be repeated. Hedera network fees and third-party provider charges may also apply. Purchase links lead to the provider's own checkout; Orion does not process card payments.

## Develop locally

### Stack

**TanStack Start · React 19 · TypeScript · Vite · Tailwind CSS 4 · TanStack Query · Capacitor**

Public chain reads use Hedera's mirror node. Local signing uses `@hashgraph/sdk`; WalletConnect signing uses the compatible `@hiero-ledger/sdk` classes. Do not mix SDK transaction classes across these signing paths.

### Quick start

With Bun and Node.js installed, clone this repository and run:

```sh
bun install
bun run dev
```

The development server runs at `http://localhost:8080`. Cloud-backed features also need the project's configured environment; cloning the repository alone does not supply private service credentials.

### Checks and output

```sh
# Requirement and regression tests; keep worker count modest
bun run test -- --maxWorkers=2

# Web production build
bun run build

# Dependency advisory check
bun run audit:deps

# Separate packaged-app output
bun run build:native

# Sync that output into the iOS project
bun run ios:sync
```

The dependency check is not a clean security-audit badge: some advisories may remain pending upstream releases. Review its output and the saved safety report rather than treating a passing command as proof that every dependency is vulnerability-free.

Native packaging uses **`vite.native.config.ts` → `dist-native`**. Keep it separate from the web build. Archiving and TestFlight upload require a compatible macOS/Xcode runner, signing assets and App Store Connect credentials; the workflows live under `.github/workflows/`.

### Repository map

```text
src/routes/          App pages and HTTP endpoints
src/components/      Wallet UI, Studio, signing and recovery screens
src/lib/             Chain reads, signing, encryption and server functions
src/test/            Requirement and regression tests
public/              App icons and public files
scripts/             Packaging and dependency checks
ios/                 Capacitor iOS project
.github/workflows/   Native archive and delivery workflows
docs/                Readiness, safety and submission notes
```

### Configuration discipline

Keep private credentials in project secrets, never in source or a `VITE_*` variable. SentX public reads use `SENTX_API_KEY`; prepared trading requires separate `SENTX_AFFILIATE_KEY` access. Native request proof requires the configured server signing secret. Use the existing Lovable Cloud configuration for authentication and encrypted backup access.

Never commit, log or send private keys, recovery words or device codes to external services. Automated checks should use synthetic wallet fixtures and mocked signing—not real funds.

## Readiness and project notes

- [Safety fix report](docs/SAFETY-FIX-REPORT.md) — recorded findings and verification notes, not an independent audit.
- [Store submission checklist](docs/STORE-SUBMISSION.md) — native delivery and owner responsibilities.
- [Draft App Review notes](docs/APP-REVIEW-NOTES.md) — requires owner and qualified review; check against the current app before submission.
- [Current roadmap](roadmap.md) — outstanding work and verification dependencies.

Physical-device biometrics, funded transactions, full email recovery and native release delivery need their own end-to-end checks. Legal drafts and provider licensing documents are not finalized by this README.

---

<div align="center">

**Orion · A Hedera Wallet**

[Website](https://orion-hedera.app) · [Company](https://orion-hedera.app/company) · [Security](https://orion-hedera.app/security) · [Privacy](https://orion-hedera.app/privacy)

Support: [support@orion-hedera.app](mailto:support@orion-hedera.app) · Privacy: [privacy@orion-hedera.app](mailto:privacy@orion-hedera.app) · Security: [security@orion-hedera.app](mailto:security@orion-hedera.app)

Built with [Lovable](https://lovable.dev).

</div>

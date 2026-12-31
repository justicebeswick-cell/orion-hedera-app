# Wallet security
- New encrypted wallets use versioned AES-256-GCM with authenticated version context, 32-byte random salts and Argon2id (64 MiB, four passes); retain legacy v1 three-pass reads without silent rewrites so existing wallets remain accessible.
- Generate SDK BIP-39 24-word recovery phrases (256-bit entropy) only with Web Crypto available; never substitute weak randomness or expose key material to the server.
- Unlock authority is memory-only and bound to the encrypted wallet revision; browser markers can revoke but never authorize it, preventing marker-only privacy-gate bypasses without changing signing or ciphertext formats.
- Studio custom jobs and contact names belong in user-context data, never trusted model instructions; check tool permission inside execution so model calls cannot bypass advertised restrictions.
- AI remains public; enforce wallet-tool allowlists and unsigned drafts in handlers, never exposing keys or granting model signing authority.

# NFTs
- NFTs use paginated mainnet mirror ownership reads and inert HTTPS/IPFS image metadata; transfers recheck ownership and recipient eligibility, sign one serial through the existing signer, and require a SUCCESS receipt before reporting success.
- NFT receiving uses a shared numbered-account readiness check and explicit collection association in Receive and NFTs; use the existing signer with a SUCCESS receipt, never silently change on-chain receiving settings.
- Studio's NFT area loads lazily and reuses the Vault gallery and minter; market figures come from SentX's keyless public feed through nft-market.ts, which validates every row and only opens sentx.io addresses, so third-party data cannot redirect a trade.
- NFT media links go through nftUrls() in nfts.ts, which re-points every IPFS link to the working hosts in order (SentX's picture host first, then public gateways) and escapes # in file names; never hard-code a single IPFS host, because public hosts stop serving without notice.
- Market collections that are ERC-721 contracts have no HTS token list, so getCollectionNfts falls back to read-only mirror contract calls (tokenURI) and marks those NFTs with an empty account_id; NftArtwork shows film artwork as a muted video, which is why media-src allows https.
- Kabila closed its products, so its trade code was removed; SentX stays link-out until it approves Orion. Discover's app list is dapp-directory.ts: add an app only after opening its address, with its logo stored as a project asset pointer.
- Owned-NFT rarity comes from SentX's public wallet-inventory feed through the nft-rarity server function (that feed refuses cross-origin browser reads); rows are validated by rarityFromRow, hidden or missing rarity shows no badge, and the hologram eases toward a target angle in one requestAnimationFrame loop, so inputs call aim(), never paint().

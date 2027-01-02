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
- Kabila closed its products, so its trade code was removed. Discover's app list is dapp-directory.ts: add an app only after opening its address, with its logo stored as a project asset pointer.
- SentX data needing a key goes through sentx.server.ts from the server functions in sentx.functions.ts (owner's SENTX_API_KEY with the X-Sentx-Project header; trades use the separate SENTX_AFFILIATE_KEY); rows are validated in sentx.ts, HBAR-priced only, and rarity is read from each collection's SentX list, so missing or hidden rarity shows no badge.
- SentX prepares every buy, list and delist transaction, so sentx-trade.ts decodes and checks it before the key signs (a purchase pays at most the reviewed price and delivers that NFT; a listing allows only that one serial to the announced spender; smart-contract collections are refused); never sign marketplace bytes outside those checks.
- The NFT hologram eases toward a target angle in one requestAnimationFrame loop, so inputs call aim(), never paint().

# Practice wallet
- The practice wallet (/demo, testnet-demo.ts) is the only testnet path: own throwaway key, mirror and client, never the keystore, so it cannot touch a real wallet.

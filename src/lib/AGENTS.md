# Wallet security
- New encrypted wallets use versioned AES-256-GCM with authenticated version context, 32-byte random salts and Argon2id (64 MiB, four passes); retain legacy v1 three-pass reads without silent rewrites so existing wallets remain accessible.
- Generate SDK BIP-39 24-word recovery phrases (256-bit entropy) only with Web Crypto available; never substitute weak randomness or expose key material to the server.
- Unlock authority is memory-only and bound to the encrypted wallet revision; browser markers can revoke but never authorize it, preventing marker-only privacy-gate bypasses without changing signing or ciphertext formats.
- Studio custom jobs and contact names belong in user-context data, never trusted model instructions; check tool permission inside execution so model calls cannot bypass advertised restrictions.
- AI remains public; enforce wallet-tool allowlists and unsigned drafts in handlers, never exposing keys or granting model signing authority.
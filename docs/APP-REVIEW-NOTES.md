# Draft — lawyer and owner review required

Terms, service fees, licensing obligations and the encryption/export declaration require qualified review before submission. No money-transmitter exemption is asserted. Physical-device and funded transaction tests have not been completed.

# Orion — App Review Notes (paste into App Store Connect → App Review Information → Notes)

## What Orion is
Orion is a self-custody (non-custodial) wallet for the Hedera network, operated by Orion Digital LLC.

## Self-custodial architecture
- Private keys and the 24 recovery words are generated on the user's device and encrypted there (AES-256-GCM, key derived with Argon2id from the user's device code). On iOS the encrypted wallet is kept in device-only secure storage.
- Orion's servers never receive a private key, recovery words or the device code. Orion cannot sign, move, freeze or reverse a transaction and cannot reset a code or restore a wallet.
- User funds sit in the user's own Hedera account on the public ledger. Orion operates no omnibus or pooled account and never takes possession of customer HBAR or tokens.
- Every transaction is shown for review (amount, recipient account ID, network fee and the action, such as token association or staking), signed on the device with the device code or biometrics, and submitted directly to Hedera.
- Optional email backup stores only an already-encrypted backup file; its passphrase never leaves the device, so Orion cannot open it.
- In the app: Settings → Security → "How your keys work". Public page: https://orion-hedera.app/security

## Buying and swapping
- Card purchases of HBAR are not processed by Orion. The user is handed to a third-party provider's own checkout (Banxa, Transak or Alchemy Pay), which handles payment, identity checks and delivery to the user's account.
- Swaps are on-chain SaucerSwap transactions signed by the user. Orion charges a 0.5% service fee in HBAR as a separate transfer the user reviews and signs; Orion never holds the swapped tokens.
- NFT listings and purchases use SentX and are likewise signed by the user on the device.
- [OWNER TO ATTACH] Licensing or registration documents from each payment provider. These must come from the providers themselves; none are included here.

## How to test without funds
- Reviewers can create a wallet using a new device code of at least 12 characters/digits. Funding addresses and QR codes require a checked backup first. General Studio chat and public information are available without funding.
- Sending, staking and swapping require HBAR for network fees. Do not claim these paths are end-to-end tested without real-device evidence. A practice wallet on Hedera testnet is available from the welcome screen ("Try a practice wallet first"); it uses free test HBAR from Hedera's faucet and is separate from real wallets.

## Contact
- Support: support@orion-hedera.app
- Privacy requests: privacy@orion-hedera.app
- Security reports: security@orion-hedera.app

## Not claimed
- These notes describe how the app works. Whether any licence or registration applies to Orion Digital LLC in a given region is a legal question for the owner's counsel and is not asserted here.

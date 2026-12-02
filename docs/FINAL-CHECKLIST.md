# Orion — End-to-End Release & QA Checklist

Use this checklist to verify every user flow and failure path before promoting a release to production.

## 0. Network Flag — Run on Hedera Testnet First

Orion uses a single environment flag in `src/lib/network.ts`:

| Environment | Setting | Mirror Node | Explorer | WalletConnect Chain |
| --- | --- | --- | --- | --- |
| **Testnet QA** | `VITE_HEDERA_NETWORK=testnet` | `https://testnet.mirrornode.hedera.com` | `https://hashscan.io/testnet` | `hedera:testnet` |
| **Mainnet Production** | `VITE_HEDERA_NETWORK=mainnet` (or unset) | `https://mainnet-public.mirrornode.hedera.com` | `https://hashscan.io/mainnet` | `hedera:mainnet` |

- **Before testing on Testnet:**
  1. Set `VITE_HEDERA_NETWORK=testnet` in a local/staging build (do **not** flip the live `orion-hedera.app` production deployment to testnet).
  2. Confirm the amber **`TESTNET MODE — Test HBAR only (not real funds)`** banner appears at the top of the app.
  3. Fund a fresh test wallet using the Hedera Portal Testnet faucet (`https://portal.hedera.com`).
  4. **Note on Swaps & Fiat On-Ramp:** SaucerSwap V1 pools (`src/lib/swap.ts`) and fiat on-ramp providers (Banxa, Transak, Alchemy Pay) operate on **mainnet only**. Verify their UI, quotes/fee previews, and checkout handoff without executing real-money purchases during testnet QA; verify a tiny live swap only after explicit mainnet confirmation.
- **Switching to Mainnet (requires explicit owner confirmation):**
  - Confirm all Testnet items below pass, then verify `VITE_HEDERA_NETWORK` is unset or set to `mainnet`, confirm the Testnet banner is gone, and run a small owner-approved mainnet smoke test.

---

## 1. New User Onboarding
- [ ] Open Orion in a fresh browser profile / private window with no saved wallet.
- [ ] Confirm landing copy matches plain-English positioning ("Earn on your HBAR and schedule payments, without giving anyone your keys."), 3-step How it works, and FAQ.
- [ ] Start **Create wallet** and confirm the 4-step progress indicator guides setup to a usable wallet in under 2 minutes.
- [ ] Confirm the 1-sentence Hedera account creation explanation is clear and free of jargon.
- [ ] With 0 HBAR balance, confirm Home, Send, Stake, and Schedule route to **Buy HBAR / Receive** instead of showing an error.
- [ ] Confirm first-send, first-stake, and first-scheduled-payment interactive tips appear once and can be skipped cleanly.

## 2. Buy Flow (Fiat On-Ramp)
- [ ] Open **Buy HBAR** from the empty-balance Home screen and from the main navigation/menu.
- [ ] Confirm **Banxa** is selected by default and switching to **Transak** or **Alchemy Pay** updates the checkout link and fee estimate cleanly.
- [ ] Enter valid ($50) and invalid ($5, $50,000, non-numeric) USD amounts; confirm validation blocks out-of-range values.
- [ ] Confirm estimated provider/network fees, estimated HBAR received at live price, prefilled wallet address, and the disclaimer that the provider handles payment & KYC (not Orion).
- [ ] Open checkout URL in a new tab and verify the wallet address is prefilled (do not complete a real purchase during testnet QA).

## 3. Backup & Restore on a Second Device
- [ ] Open **Recovery** (`/recovery`) and confirm current status shows **Not backed up** until a backup is completed.
- [ ] Confirm the Home backup reminder appears and can be snoozed for 7 days.
- [ ] **Recovery phrase:** Reveal the 24-word recovery phrase, complete the word-confirmation quiz, and verify backup status updates to **Backed up**.
- [ ] **Encrypted backup file:** Export a client-side encrypted backup with a separate backup passphrase.
- [ ] **Second device restore:** On a clean browser/device, open **Wallet → Restore**, upload the encrypted backup file:
  - [ ] Confirm a wrong backup passphrase is rejected with a clear error.
  - [ ] Confirm the correct backup passphrase restores the exact same account ID and signing capability.
- [ ] **Passkey / Biometrics:** Enable biometric/passkey unlock in Settings → Security, lock the wallet, and confirm unlock works (and device code remains a working fallback).

## 4. Send HBAR & Safety UX
- [ ] Save a test contact in **Address book**; select it in **Send** and verify the saved contact name appears.
- [ ] Enter a **new, unsaved** Hedera account ID; verify the new-address warning appears and the **"What you're approving"** modal highlights the first and last characters and requires explicit confirmation before signing.
- [ ] Enter an amount above your Settings → Security large-spend threshold (default 100 HBAR) and confirm the large-spend warning appears.
- [ ] Confirm **"What you're approving"** shows action, amount + local currency equivalent, recipient, estimated fee, and total before signing.
- [ ] Approve with device code or biometrics; confirm transaction succeeds, balance updates, and **History** shows status, timestamp, and a working HashScan explorer link.

## 5. Receive, Request HBAR & Deep Links
- [ ] Open **Vault → Receive** and confirm your account ID and QR code display cleanly.
- [ ] Copy account ID and confirm toast feedback.
- [ ] Enter an optional requested HBAR amount (verify live fiat estimate) and note; confirm the QR code updates to an Orion payment-request link.
- [ ] Tap **Copy link** and **Share**; open the copied link (`/vault?section=send&to=...&amount=...&memo=...`) in another tab/device and confirm **Send** opens prefilled with recipient, amount, and note.

## 6. Token Association & Spam Protection
- [ ] Send a testnet HTS token to the test account and confirm Orion displays the plain-language **"Allow this token in your wallet"** prompt with the small fee preview beforehand.
- [ ] Approve association and verify the token appears in holdings and balance updates.
- [ ] Verify unknown/unverified tokens are flagged, suspicious names/URLs show a scam warning, and **Hide token** / **Show hidden** works across Home, Vault holdings, and incoming requests.

## 7. Stake & Claim Rewards
- [ ] Open **Stake** and confirm estimated annual rewards appear in both HBAR and your selected local currency.
- [ ] Confirm node details show plain-language uptime, reward rate, and capacity, and the **Recommended** node is highlighted with a **Stake with recommended** shortcut.
- [ ] Stake to the recommended node, approve in **"What you're approving"**, and verify the staked node updates on-chain.
- [ ] Tap **Claim rewards**, approve, and verify the reported payout matches mirror `staking_reward_transfers` (or clearly states no pending rewards).

## 8. Swap (Mainnet Verification Only)
- [ ] Open **Vault → Swap**, select a token pair (e.g. HBAR → USDC), and verify quote, minimum received, price impact warning (if >3%), and fee disclosure appear clearly.
- [ ] Confirm **"What you're approving"** displays exact sell/receive amounts, slippage protection, and fees before signing.
- [ ] *(Mainnet only, after owner confirmation)* Execute a tiny swap and confirm balance updates and HashScan receipt.

## 9. Scheduled & Recurring Payments
- [ ] Open **Vault → Payments** and confirm Hedera's 62-day protocol limit, Orion's 60-day scheduling window, and estimated fee are disclosed clearly.
- [ ] Create a one-time scheduled payment and confirm it appears in both **Timeline** and **Calendar** views with **Pending** status.
- [ ] Edit a scheduled payment (cancels old Hedera schedule, creates new one) and verify status updates cleanly.
- [ ] Cancel a scheduled payment and confirm status changes to **Canceled**.
- [ ] Create a **recurring** payment (weekly or monthly) with an end count or end date; confirm the plain-English summary (e.g. *"Sends 50 HBAR every month until Dec 2027"*) and reminder indicator work as expected.

## 10. WalletConnect dApp Signing
- [ ] Open **Studio → Discover** (or dApp WalletConnect panel), pair with a Hedera dApp via QR scan or `wc:` link.
- [ ] Confirm the connection proposal sheet displays dApp name, URL, account ID, and requested methods, and approves/rejects cleanly.
- [ ] Trigger a signing request from the dApp and confirm Orion shows the Phase 7 **"What you're approving"** preview (action, amount + fiat, recipient + new-address check, max fee, total).
- [ ] Approve a valid request and reject another; confirm rejected requests return an error to the dApp without moving funds.

## 11. Failure Cases & Resilience
- [ ] **No network / Offline:** Turn on Airplane Mode or Chrome DevTools Offline; confirm the **You're offline** banner appears, the app shell stays stable, and transfers fail gracefully with a clear message.
- [ ] **Insufficient balance:** Attempt to send more HBAR than the account holds; confirm a clear error prevents misleading success states.
- [ ] **Rejected signature / Wrong device code:** Enter a wrong device code or cancel biometric/WalletConnect approval; confirm the transaction is aborted with a clear error and no funds move.
- [ ] **Invalid inputs:** Test negative/zero amounts, malformed account IDs (`0.0.abc`), and empty fields across Send, Buy, Swap, Request HBAR, and Schedule; confirm validation blocks submission everywhere.
- [ ] **Privacy & Security checks:** Verify Settings → General → **Anonymous product analytics** opt-out stops local event recording; verify `/security`, `/privacy`, `/terms`, `/changelog`, and `/company` load cleanly in light and dark mode on mobile (390px) and desktop.

---

## 12. Owner Sign-Off Before Mainnet Launch
- [ ] All `TODO` placeholders filled in (`/company`, `/security`, `/changelog`, legal entity & support email, audit/repo/community links).
- [ ] Terms of Service and Privacy Policy reviewed by legal counsel.
- [ ] Owner explicitly confirmed switching from Testnet QA to **Hedera Mainnet** (`VITE_HEDERA_NETWORK=mainnet`).
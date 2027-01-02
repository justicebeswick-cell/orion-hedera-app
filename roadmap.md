# Orion Improvement Roadmap

## Green transaction confirmations (Jan 2)
- [x] Restyle the shared completed-transaction seal as a green circle with a centered checkmark; use it for reward-claim confirmations too. Shared signing results cover sends, swaps, NFT actions and schedules; staking-node changes already use the same seal. Existing receipt details and reduced-motion behavior remain.
- [x] Verify reward-claim completion and receipt/swap regressions: 27 focused checks passed. No real transaction signed, physical-phone check or publication performed.

## Receive access and Security wording (Jan 2)
- [x] Remove the checked-backup restriction from Receive, keeping the new-wallet creation funding check unchanged; seven regression checks pass and the address/QR is visible in the running app at desktop and phone sizes.
- [x] Remove the guessing-cost bullet and Audits/source-code/releases section from Security; verify their absence and renumber vulnerability reporting. Not published.

## Reference color theme (Jan 2)
- [x] Rename the reference theme to Velvet Noir; desktop and phone checks confirm selection, exact reference colors and persistence after reload. Existing themes are preserved; 24 preference tests pass.

## Incoming SentX offers
- [x] Add My offers as a dedicated Market section and account-scoped popups while Orion is open.
- [x] Verify received offers, no duplicate alerts, outgoing-offer exclusions and empty/error states; 48 focused checks pass and My offers opens in the running app. Live receipt of a real new offer remains unverified.

## Marketplace artwork reliability
- [x] Recover broken supplied picture links using the NFT's published metadata and SentX's indexed artwork across listings, activity and collection items; handle shifted serial pages, image-only metadata, on-chain art and reconnection. All 570 regression tests pass.
- [ ] Check artwork recovery and network reconnection, plus current artwork across every marketplace category in the browser.
- [ ] Restore unavailable original artwork for older MFW's Big Fat Art Bag delisting events; the published image CID returns 404 from SentX's host and alternative gateways did not supply it. Requires the collection publisher to restore the original, not replacement artwork.

## Recovery phrase reveal
- [x] Replace raw private-key viewing with the saved 24 recovery words and a compact Reveal / Copy / Close panel, keeping warnings and device-code checks.
- [x] Check Accounts at desktop and phone sizes with a synthetic wallet; eight recovery protection and storage tests pass. Wallets without a saved phrase keep an unavailable notice rather than invented words.

## Seamless SentX marketplace inside Orion
- [x] Resolve rejected SentX credential verification: first saved key returned HTTP 401 `AUTH_INVALID`; after owner re-entered a fresh provider copy, the direct request with `X-Sentx-Project: Orion` returned HTTP 200, success true and one real NFT. `SENTX_API_KEY` is securely saved; permissions and restrictions unchanged.
- [ ] Show genuine new listings, the selected wallet’s listings and live marketplace updates with each NFT’s published rarity diamond; waiting on a supported SentX read-only connection.
- [ ] Verify public browsing and wallet-specific listings for an ordinary Orion user without requiring them to provide an API key.
- [ ] Keep every trade behind the user’s explicit wallet approval; direct trading still waits on supported SentX partner access.

## Missing rarity diamonds on the live site
- [x] Reproduce missing badges on the published site in Studio and confirm Vault uses the same lookup; the public test wallet shows badges in preview but the published rarity lookup returns an unavailable error.
- [ ] Connect the supported SentX API and verify the affected wallet on the published site; waiting on a SentX read-only connection.
- [x] Make failed rarity visible and retry it with NFT refresh; Studio and Vault checks passed at 466px and 1280px, with 20 regression tests passing. The live-site lookup remains blocked pending the supported connection.

## Premium owned-NFT viewing
- [x] Smooth phone and pointer tilt with frame-based easing, and show real SentX rarity diamonds on owned NFTs.
- [x] Verify fluid tilt, reset, rarity tiers and hidden/unavailable rarity in the running app (simulated phone-tilt sensor and a real public wallet) and regression tests. Tilt on a physical iPhone remains unverified.
- [x] Open owned collectibles in a dimensional holographic display with interactive angles, original-artwork mode and reset, shared by Studio and Vault.
- [x] Verify phone and desktop interaction with real artwork and a simulated held NFT, touch tilt, keyboard angles, reset, original mode and reduced motion; 39 NFT checks pass. Physical iPhone viewing remains unverified.

## Automatic folding-screen dock
- [x] Remove the position choice and ignore older saved dock choices.
- [x] Switch smoothly between Bottom on phone-sized screens and Side on unfolded roomy displays.
- [x] Verify folding, landscape phones, navigation and reduced motion in the browser; all 452 tests pass. Physical foldable behavior remains unverified.

## Recent events and distinctive Settings
- [x] Raise Home’s recent section and rename it Recent events.
- [x] Refine Settings with distinctive Orion glass groups and typography while preserving every control.
- [x] Check Home and Settings at 390px, 652px, 1024px and 1280px in Dark and Lavender, with all category controls and links preserved; 38 regression checks pass. Physical iPhone appearance remains unverified.

## Home action buttons aligned with the HBAR amount
- [x] Enlarge the four unfolded Home actions and raise them so their vertical center matches the HBAR row; browser checks confirm the alignment and no sideways overflow.
- [x] Answered: the Build iOS workflow runs on every push to main and can be started manually from GitHub → Actions → Build iOS → Run workflow; Apple then processes the upload before it appears in TestFlight.

## Home Send action color
- [x] Match Send's accent color to the other Home actions; all four action icons have the same computed color in the running app.

## Portfolio chart price viewer and balance alignment
- [x] Add touch, mouse and keyboard scrubbing with the historical portfolio price and timestamp; dragging retains the selected price after release and Escape clears it.
- [x] Lift and precisely center the Performance balance; browser checks passed at 669px and 390px, and all 451 regression tests pass.

## Daily spending limit after clearing the activity log
- [x] Keep completed sends counting toward the daily cap even when the owner clears the activity log, using a separate rolling send ledger that carries over still-recent records.
- [x] Verify the cap through the Vault send flow and the Settings clear button, plus failed, expired, other-wallet and pre-ledger sends; seven requirement checks pass.

## Weekly confirmed transaction measurement
- [x] Record confirmed sends, stakes, swaps and claims without wallet or financial details.
- [x] Verify both signing methods, success/failure, opt-out, testnet exclusions and non-blocking measurement: 51 counting checks and all 425 regression tests pass; event schema validates.

## iOS CI diagnostics and TestFlight
- [x] Apply the supplied archive logging, error annotations, run-number versioning and TestFlight upload steps without changing signing or protected native/web files.
- [x] Check workflow YAML/shell behavior with simulated Apple tools, unchanged setup/signing/triggers, and plist values; all 350 tests across 67 files pass, including iOS biometric integration.
- [ ] Confirm a real archive and TestFlight upload — requires GitHub Actions, Xcode and the three App Store Connect secrets in GitHub.

## Liquid-glass Home docks
- [x] Match the supplied recording on Bottom and Side with visible labels, a gliding magnifying lens and a subtle refractive glass rim.
- [x] Verify simulated finger slides and mouse drags do not navigate, deliberate taps still work, reduced motion remains respected, and both docks fit 390px, 669px and desktop screens; physical iPhone behavior remains unverified.

## Premium splash refinement
- [x] Refine the lavender atmosphere, flowing highlight, logo reveal and lettering without changing branding or startup timing.
- [x] Verify phone, unfolded and desktop startup, reduced motion and all ten existing launch/branding checks; physical native startup remains unverified.

## Purple logo and Orion name restoration
- [x] Restore the original purple loop across app screens, splash and icons while preserving logo size and splash timing.
- [x] Restore the Orion app name and original Orion lettering throughout visible copy and native display names.
- [x] Verify Home, Vault, Stake, Studio and Settings at 535px and desktop, splash completion, matching icons and all 295 existing tests. Physical installed icons remain unverified.

## ORIUM branding
- [x] Rename visible app identity while preserving wallet access, domains and operator information.
- [x] Integrate the supplied loop logo, first-O wordmark, premium splash and matching installed icons.
- [x] Verify phone, unfolded and desktop presentation and reduced motion; 295 regression tests and 13 final branding checks pass. Installed native appearance remains unverified.

## Standard Home features
- [x] Remove Home Screen switches from General and enable all four features, including previously disabled saved choices.
- [x] Verify General and Home in the running app with old disabled settings; all 29 focused checks pass.

## Original white-orbit branding restoration
- [x] Stop Saturn refinements and restore the original white-orbit logo, splash and web/native icons without undoing other app improvements.
- [x] Verify original splash completion and Home, Vault, Stake, Studio, Settings and Company at phone, unfolded and desktop sizes; ten branding/launch checks pass. Installed native appearance remains unverified.

## Faster Home LCP
- [x] Prioritize the approved opening logo and remove its delayed fade/blur while retaining the surrounding presentation.
- [x] Serve Home's visitor-independent HTML statically and shorten the opening hold without changing wallet behavior.
- [x] Verify LCP timing on phone and desktop, static build output, and the existing launch checks.

## Stationary AI Studio
- [x] Keep the phone chat Send button clear of the side dock without moving the dock or changing the stationary chat layout; verified at 320px, 390px, 669px, 679/680px and desktop, plus the unchanged bottom dock. Nine focused checks pass.
- [x] Keep Studio’s outer screen still, raise the chat area and contain scrolling within panels and conversation history.
- [x] Check 466px, 538px, 768px and desktop views with both docks, visible typing and internally scrolling long conversations; 11 existing checks pass. Physical iPhone keyboard and elastic scrolling remain unverified.

## Compact Home spacing
- [x] Tighten holdings, staking and recent-activity spacing in folded/unfolded views without changing controls or either dock.
- [x] Verify Home grouping, Swap navigation and no horizontal overflow at 466px, 768px and 1280px with both docks; five dock checks pass. Physical iPhone behavior remains unverified.

## Vault visual upgrade
- [x] Refine Vault navigation, typography, glass finishes and shared form controls across phone and wider screens.
- [x] Redesign Send, Receive, Swap, Market & ETF, Buy, Payments, Pact, Limits and Events without changing signing or payment rules.
- [x] Combine Holdings and NFTs in Assets, retaining token transfers, NFT receiving/transfers and creation tools, and existing entry links.
- [x] Verify all Vault sections, preserved form drafts, real account reads and all 231 tests; checked 360px, 538px, desktop and Light theme without submitting payments.

## Staking screen refresh
- [x] Show paid rewards over the last 30 days with timestamp-bounded, paginated reads and enlarge the current staking node logo to 56px; verified mainnet reward responses and staking screen, with reward tests passing.
- [x] Match the supplied staking summary and searchable node-table layout with real rewards and existing signing; verified real mainnet node search, selection, claim dialog, and folded/unfolded/light/desktop layouts. Reward claim checks pass; no on-chain transaction submitted.

## Brand artwork and launch motion
- [x] Remove background stars throughout the app and slightly slow the loading orbit while allowing the full revolution to finish before fading; verified phone/desktop startup and existing timeline tests.
- [x] Apply the selected IMG_0250 icon artwork across all Orion screens and native startup images, retaining counterclockwise loading motion and existing installed icons; verified 12 screens at three display sizes.
- [x] Use IMG_0248-2 unchanged on loading and in-app screens; keep the sphere stationary and animate only the original orbital light without extra overlays.
- [x] Match IMG_0248's exact smooth white-light fade in the agreed black-and-lavender colors and strengthen star shimmer.
- [x] Brighten the shaded white orbit, align the loading star and trailing illumination on one exact circle, and refine natural star shimmer.
- [x] Give the sky irregular star clusters and quiet gaps instead of evenly spaced placements.
- [x] Preserve the approved logo geometry with a polished-black sphere, a thicker/brighter white-to-lavender orbit, outward glow, and elegant twinkling constellations on launch, unlock, and wallet screens.
- [x] Preserve IMG_0242-3’s exact artwork while blending its color and outward glow into the app, including wallet connection previews.
- [x] Replace the missed wallet-connection icon and native iOS/Android startup artwork; verify current screen logos share the restored artwork.
- [x] Restore IMG_0242-2’s original sphere and orbital artwork with one app-matched lavender glow radiating seamlessly outward; update in-app and installed icons.
- [x] Make the logo sphere black, match its purple details to Orion lavender, and carry the radiating glow across in-app and installed icons.
- [x] Restore a smooth circular loading-screen orbit with a lavender shooting-star glow following the white light; respect reduced motion.
- [x] Refine the central sphere using IMG_0207 as the elegance reference while preserving the black-and-lavender palette and loading animation.

## Folded and unfolded lock screen
- [x] Center the lock screen on both axes with symmetric system-area clearance and compact spacing on short screens; verify keypad access at folded and unfolded sizes.

## iPhone biometric unlock
- [x] Add and register the missing native Face ID/Touch ID Keychain component for TestFlight builds.
- [x] Verify project integration and automated checks; iOS build number incremented to 17.
- [x] Confirm the implementation accepts Touch ID as well as Face ID without a Face-ID-only restriction.
- [ ] Install the next TestFlight build containing the active-app enrollment fix, then confirm real Face ID/Touch ID setup and unlock — requires TestFlight distribution.

## Public readiness cleanup
- [x] Recommend a company name after preliminary web checks: Beswick Labs; registry/trademark clearance still needed before adoption, and the Orion app remains unchanged.
- [x] Replace visible unfinished copy with accurate product information and remove unavailable cross-chain advertising.
- [x] Add shared optional company/contact/link details so verified information can be added later without redesigning pages.
- [x] Replace placeholder release history with verified dated updates; polish legal drafts while retaining their review status.
- [x] Verify public pages at 360px, 538px and desktop, real public-account Vault navigation, and all 223 existing tests.
- [x] Publish contact (`Orion-Labs@Outlook.com`), founder profile (Justice Beswick), and studio profile (Orion Labs) across public pages.
- [x] Publish clean live Privacy Policy and Terms of Service under Orion Labs with draft notices removed (owner plans formal incorporation and legal review later).
- [ ] Publish an independent audit report — awaiting a completed independent audit, not an automated scan.

- [x] **Phase 1: Positioning and Copy** — Outcome-focused headline, plain-English landing & meta copy, 3-step How it works, short FAQ, jargon cleanup
- [x] **Phase 2: Onboarding** — Under-2-minute guided setup, progress indicator, automatic token association prompts with fee preview, empty-balance buy routing, skippable interactive tooltips
- [x] **Phase 3: Fiat On-Ramp** — Swappable on-ramp providers (Banxa default, Transak, Alchemy Pay), prefilled wallet address, fees/estimated HBAR/KYC disclaimer, prominent header & menu placement
- [x] **Phase 4: Recovery** — Passkey unlock, client-side encrypted backup export & new-device restore, verified recovery phrase backup, "What happens if I lose my phone?" status screen, snoozable backup reminder
- [x] **Phase 5: Trust and Transparency** — Public Security page, marked TODO placeholders (audit, repo, team, changelog), footer + lawyer-review legal templates, codebase security review & HTTP security headers
- [x] **Phase 6: Make the Differentiators Effortless** — Staking rewards in HBAR + local currency & plain-English node details with Recommended default, one-tap Claim rewards, scheduled payment calendar/timeline/edit/reminders, recurring payments with end date/count, Hedera 60-day schedule limits
- [x] **Phase 7: Safety UX** — Plain-English approval preview before every signature, address book & new-address warning, spam token warnings/hiding, fee previews + explorer links, safety settings
- [x] **Phase 8: Distribution** — Installable PWA polish, WalletConnect dapp signing, deep links & Request HBAR QR, Capacitor store guide, privacy-respecting opt-out analytics, ecosystem directory copy
- [x] **Final Checklist** — End-to-end Hedera testnet verification checklist (`docs/FINAL-CHECKLIST.md`) with explicit `VITE_HEDERA_NETWORK` testnet/mainnet flag (`src/lib/network.ts`)
- [x] Refine installed icons with a darker purple background and closer shooting-star orbit, preserving the sphere and original white-light fade.
- [x] Use the icon selected in IMG_0250 for installed icons; prepare the opaque 1024px iPhone AppIcon and increment the native build to 18. Signed archival and TestFlight upload require Xcode on a Mac.

## Home purple alignment
- [x] Make the Swap button and the other Home purples use the exact "Create or connect a wallet" purple, finished with a soft sheen, a gentle top-to-bottom shade and a purple glow instead of a flat fill; verified the button color and finish on screen and all 233 tests.

## Retail wallet design refinement
- [x] Refine non-Home wallet and public screens using all fourteen folded/unfolded references, with freedom to improve their visual finish; keep Home unchanged.
- [x] Polish compact Vault forms, staking, Studio and Settings with the wallet-button purple and adaptive wider layouts, preserving all wallet actions.
- [x] Verify unchanged Home layout/action/card/dock styles, real public-account navigation and retained payment drafts at 390px, 538px, 768px and desktop; 233 tests passed, followed by 27 focused checks after final refinements. No on-chain payment submitted; physical iPhone Duo not available.

## Pact removal and wallet consistency
- [x] Remove Pact from Vault, the app menu, its page and outdated release copy; the old page now returns not found.
- [x] Give Swap grouped input, matching figure sizes and two-decimal balance/output display; preserve exact raw input and Max units, with five presentation checks.
- [x] Restore Home’s exact navigation shape, position and selected style; browser comparisons match at 390px, 538px, 768px and 1280px across Vault, Stake, Studio and Settings.
- [x] Remove bright typing-field outlines; verify no outline/shadow while typing and retain button/navigation keyboard focus.
- [x] Remove the non-Home wallet chip’s purple dot, show the saved wallet name (Wallet fallback), and enlarge Vault section buttons to 46px; saved name verified through Home’s rename form.
- [x] Give Home’s chart a lavender resting line and animated real-update movement with green/red pulses and reduced-motion support; downward pulse/rest observed live, both directions checked automatically.
- [x] Show a small live USD equivalent beneath the HBAR send amount; verified real prices with 2,500 and 5,000 HBAR, without changing signed amounts.

## Live one-hour chart
- [x] Simplify Receive’s duplicate copy/share controls to one uniform Copy Wallet ID button; verified clipboard contains the selected mainnet account ID, even with a payment amount entered, and retained the request QR.
- [x] Add 1 HR as the opening timeframe with genuine minute history and existing ten-second observations; the opening timeframe requirement is met.
- [x] Refine line movement and green/red pulses with softer, longer easing and reduced-motion support; real mainnet wallet showed 60–63 observations, changing chart paths and an upward pulse, with no errors or overflow at 390px, 538px and desktop. Reopening resets to 1 HR.

## Chart and Studio polish
- [x] Add an AI Studio-only night sky with delicate constellations and subtle twinkling; verified 390px, 652px and desktop, reduced motion, and no stars on Vault.
- [x] Align Market and ETF cards with matching side-by-side widths and heights.
- [x] Add current HBAR 24-hour volume and market cap to Market; verified live CoinPaprika USD figures and retained equal side-by-side card sizes.
- [x] Move Home wallet-name edit and copy controls closer to the wallet bubble; verified a 4px gap without changing the remaining Home layout.
- [x] Round the one-hour chart curve without changing real observations; smooth cubic segments verified on the live chart.
- [x] Separate staking company artwork from the node name and APR; verified a real public staked wallet on phone, 768px and desktop.
- [x] Refine Studio controls and remove sub-16px composer text and automatic focus jumps; real AI reply verified with stable browser scale. Physical iPhone keyboard behavior remains unverified.
- [x] Protect market-chart scrubbing from Vault tab swipes while retaining intentional navigation; mouse and finger scrubbing stay on Market, deliberate outside-chart swipe reaches Buy, and 34 focused checks pass.

- [x] Logo orb glow tuned down: smaller, dimmer halo with a gentler pulse (owner said the first version glowed too much)
- [x] Logo orb glow shaped to the owner's new reference (IMG_0238): slight purple bloom, soft lilac-to-violet falloff

## Non-disruptive security hardening
- [x] Apply compatible dependency security patches and verify wallet regressions; remaining pinned advisories are tracked separately.
- [x] Harden the reopen privacy lock without modifying keys, backup formats or signing; forged markers cannot grant unlock authority, and public/watch-only access is preserved.
- [x] Record the phased plan, remaining advisories and audit findings.
- [x] Confirm paid AI access policy — the owner chose public access with the disclosed spending risk; leave the security finding active.
- [ ] Upgrade pinned wallet dependencies — waiting for upstream fixes and WalletConnect compatibility verification.
- [ ] Resolve the remaining WebSocket advisory — waiting for a supported upstream dependency update; no forced overrides.
- [x] Resolve Studio instruction warnings by keeping custom jobs and contact names out of trusted instructions, with handler-level permission checks and hostile-request coverage.
- [x] Recheck supported dependency upgrades without changing wallet keys, recovery or connected-wallet compatibility; supported patch commands made no changes, and exact upstream pins still block safe resolution. Dependency advisories remain active.
- [x] Reverify the privacy lock: forged markers stay blocked in the running app and five requirement checks pass; scanner status unchanged until it rescans.
- [x] Restore open, free-to-visitors AI after the owner reversed the sign-in choice; keep signing tools unavailable, enforce draft permissions, and disclose owner-paid usage exposure.
- [x] Fix Swap comma decimals; verified live typing and pasted grouped values.

## CLPR cross-chain integration
- [x] Review the supplied brief against CLPR and CLPRouter source documentation; CLPRouter explicitly limits use to testnets/local networks and prohibits real-value routing.
- [x] Confirm both mainnet preparation and a dedicated testnet section, preserving the existing wallet.
- [x] Add Cross Chain to the app menu with isolated read-only testnet checks, an external CLPRouter demo and mainnet readiness information.
- [x] Verify real testnet records, failure handling, wallet isolation and desktop/phone layouts; both Cross Chain requirements are met and all 257 tests pass. No transactions submitted; external demo signing not tested. The earlier chart-check teardown error did not recur in this full run; no unrelated code changed.
- [ ] Integrate native CLPR test-wallet signing and end-to-end messaging/settlement — awaits verified supported APIs, current channel/proof support and separate test-wallet design; no live-wallet signing reuse.
- [ ] Enable real-value mainnet routing — awaits verified deployments, independent audit, reliable proofs/receipts/refunds and owner approval.
- [x] Prepare the non-disruptive mainnet-readiness plan with official support, independent audits, proof/receipt/refund safeguards and explicit approval gates. Mainnet routing remains disabled.
- [x] Follow the owner’s latest correction: focus on live-launch preparation, stop extending the existing testnet section and leave the existing wallet unchanged.
- [x] Verify the Studio safety requirement and all 261 regression cases, including keys, recovery and biometrics; no funds moved and no wallet migration performed.
- [x] Expand Cross Chain with visible TESTNET navigation, routes, live testnet wallet/receipt reads, a simulated walkthrough and mainnet gates.
- [x] Verify open AI, wallet safeguards and Cross Chain on desktop/phone; all 274 tests pass and no funds moved.
- [x] Replace the prominent Cross Chain header shortcut with a Vault section immediately after Swap and point existing entry links there.
- [x] Replace the multi-tool testnet workspace with the actual public CLPRRouter planner embedded in Orion; preserve planner state, testnet isolation and mainnet launch gates.
- [x] Verify the simplified planner, Vault ordering, reload/fallback behavior and phone/desktop layouts without signing or moving funds; real route results, state preservation, reload, old-link redirection and 538×579 overflow checks passed as a test user.
- [x] Security hardening pass: secure randomness, no Android backups, release debugging off, secret clipboard auto-clear
- [x] Risky-request red warnings + 3s countdown, site verification, wrong-code backoff, privacy cover, Android screenshot block
- [ ] Native signing plugin, strict page security rules, optional auto-wipe (await owner decision)
- [x] Bound AI spending: every image and chat request is counted against a per-visitor and app-wide daily budget in the database, so a visitor cannot drain the owner's credits; the app's AI stays available when the counter is unreachable.
- [x] Close the wallet-privacy lock hole: unlock authority lives only in memory from a real unlock, browser markers and the old lock-off preference can revoke but never grant access; the setting that allowed it was removed.
- [x] Make the embedded CLPRRouter planner match Orion: black page, white text, purple accents in place of orange.

## Logo restoration
- [x] Restore the previous orbital logo, web/native icons and startup artwork without undoing the swap correction.

## Matte-glass dock
- [x] Lower Bottom by 10px and align Side within the right system inset rather than outside it; normal layouts at 390px, 461px, 768px and 1280px, simulated 80px right inset and Settings navigation passed. Physical iOS alignment remains unverified.
- [x] Match the supplied capsule finish in bottom and side positions with full-width content behind it.
- [x] Check folded (390px), unfolded (768px) and desktop (1280px) layouts and Settings navigation in both positions; five dock preference checks pass. Physical iPhone/OS behavior is not verified.
- [x] Refine Side to IMG_0445’s slim icon-only capsule and rounded selected item, retaining purple and matte glass; both orientations verified at 390px, 669px, 768px and 1280px, with Settings navigation and five dock checks passing.
- [x] Move Side to the far-right safe edge and reduce its footprint following IMG_0446, preserving see-through content and 44px touch targets; physical iOS system-area positioning remains host-controlled and unverified.

## Exact December 24 logo and splash
- [x] Use the original supplied video and unchanged opening frame across app branding and installed icons.
- [x] Verify full playback, reduced motion, background pause, startup completion and branding checks; physical installed iPhone appearance remains unverified.

## App Store preparation
- [x] Separate local native SPA packaging and remote API compatibility, preserving web deployment.
- [x] Verified native encrypted-storage migration failure/conflict handling and legacy unlock compatibility through automated tests.
- [x] Strong new codes/passphrases and legacy upgrade prompt.
- [x] Permission descriptions, Swap wording, production feature cleanup and legal disclosures.
- [x] AI secret guards on initial/existing chat, URL starters and text attachments; unsupported PDFs rejected.
- [x] Both build commands, 343 tests and browser flows pass, including offline local startup and splash playback.
- [ ] Validate origin-changing upgrades, SecureStorage, custom biometrics, permissions and signing on physical devices — requires a recoverable test wallet and Mac/Xcode.
- [ ] Complete organization/legal/privacy/export review, signed archive, TestFlight and App Store submission — requires owner credentials and Apple review.

## One-build batch (Dec 30)
- [x] Vault icon becomes a clean key
- [x] Face ID / fingerprint prompt appears first on the unlock screen
- [x] Unlock screen: centered logo and name, "A Hedera Wallet", more premium finish
- [x] Home balance and eye redesigned
- [x] Bottom dock anchored to the screen edge with a sleeker finish
- [x] Optional account checksum
- [x] Lavender wash covers the top half and fades to black

## Dec 30 follow-ups
- [x] Face ID prompt waits for the opening animation so iOS no longer rejects it; needs confirming on TestFlight
- [x] Bottom dock full width: already fixed in build 295 (user was on 294)

## Studio NFTs, market and app connections (Dec 30)
- [x] Rename AI Studio to Studio everywhere it is shown.
- [x] Add an NFTs area to Studio: held NFTs (view, send, receive, add a collection), live market prices with search, and the minter; checked in the browser at 390px and by 10 new requirement tests.
- [x] One-tap Paste & connect for apps, automatic connect on paste, clearer status and expired-code messages.
- [x] Owner chose both marketplaces: Kabila buying, listing and delisting run inside Orion with a pre-signing check on every purchase; SentX opens on its own site. Screens checked in the browser with stand-in listings; 17 focused tests pass.
- [x] Kabila closed all its products, so its buying, listing and delisting were removed from Orion (Dec 30).
- [x] SentX trading inside Orion — built and switched on (see Dec 31).

## Marketplace redesign (Dec 30)
- [x] NFT market: pictures load from working hosts with retries, collections shown as cards, tapping opens items and details; checked in the browser at wide and phone sizes.
- [x] Apps under Discover redesigned: 17 checked apps with their own logos, categories, search, favorites and recent; checked in the browser at wide and phone sizes.
- [x] Live asking prices for individual NFTs (in-app buying waits on the affiliate key).
- [x] Recover wrapped image uploads, including Just PFP Art; its real cover now loads in Studio.

## Studio refresh, Vault and Receive (Dec 31)
- [x] Remove Agents and the stars from Studio; lead with NFTs and Apps, keep the assistant with its model choices; checked in the browser at phone and wide sizes.
- [x] Remove the Limits screen from the Vault (limits stay in Settings → Advanced).
- [x] Receive: choose the wallet ID with or without checksum there instead of in Settings; checked in the browser and by tests.
- [x] Performance chart redrawn: clean smooth line through real observations, soft fill, date marks, reaches both screen edges.
- [x] Email verification for wallets on the website: confirm by emailed link, Verified badge, optional encrypted backup kept with the email, and "Email backup" restore on a new device; 9 requirement tests pass (access rules and screens). Real email delivery not exercised.
- [ ] Email verification inside the iPhone app — needs emailed codes instead of links, which needs an email sending address on a domain the owner sets up (More → Emails).
- [ ] Owner to decide whether "your keys never leave this device" wording should mention the optional email backup.

## Email-linked wallets and account management (Dec 31)
- [x] Create a wallet starting from the email: confirm email, 24 words made and kept locked on the device, backup locked with a recovery passphrase saved with the email automatically; checked by tests with a stand-in email service.
- [x] Returning with the same email offers the saved wallet (email plus passphrase), as chosen by the owner.
- [x] Settings → Accounts: name, linked email, recovery words and private key behind warnings and the device code, remove from device; words and warnings checked in the browser at phone size, all 514 tests pass.
- [ ] Real emailed sign-in for the email setup has not been exercised end to end — needs the owner to try it with a real inbox.
- [ ] Typed 6-digit email codes (and email setup in the iPhone app) — needs an email sending address on a domain the owner sets up (More → Emails).

## Stationary Assistant and DAPPS label
- [x] Fit the Assistant tab without vertical scrolling; keep model, message tools, starters and horizontally browsable saved content visible.
- [x] Capitalize the Studio tab as DAPPS; checked opening its panel.
- [x] Verify 652×579, 390×579, 390×844 and 1280×1800 with saved chats/images and no vertical panel movement.
- [x] Recover older multipart NFT images and skip gateway HTML error pages; real Just PFP Art cover loaded at 2230×2230 in Studio. All existing tests and the new fallback checks pass; availability of every published NFT image cannot be guaranteed.

## Immersive NFT viewer (Dec 31)
- [x] "View NFT" opens full screen: artwork floats large over a backdrop lit by the picture, with drag tilt, light base, original view and details below; checked in the browser at phone and wide sizes.
- [ ] "Move with phone" (tilting the phone moves the artwork) — only a real phone can confirm it; not exercised here.

## SentX marketplace inside Orion (Dec 31)
- [x] New listings, live activity (listed, sold, price changed, delisted), my listings and for-sale items per collection, each with genuine rarity diamonds; checked in the browser with live SentX data.
- [x] Owned-NFT rarity now comes from the owner's SentX connection (the earlier feed failed on the published site).
- [ ] Buying, listing, changing price and delisting inside Orion: switched on with the owner's affiliate key; SentX's real prepared listing and delisting passed the pre-signing check (nothing was signed). No trade has been signed end to end — needs the owner to list or buy one NFT with their own wallet.
- [x] Reviewed every new marketplace screen at phone and wide sizes; 553 tests pass.
- [x] Marketplace pictures: on-chain (Hashinal) artwork and rows SentX sends without a picture now load; 127 of 127 counted in the browser across New listings, Live, Trending and My NFTs.
- [x] HBAR an item was listed, sold and bought for: price history and offers in the listing and owned-NFT views, recent activity per collection, my offers; checked in the browser with the owner's real listing.
- [x] Collections section in the Market: SentX's ranked collections (55 at the time of the check) plus name search for any other; opening one shows every NFT with rarity and status (for sale with price, or not listed), a For sale filter and paging; checked in the browser with live data at phone and wide sizes, and by tests.

## App Store readiness (Jan 1)
- [x] "How your keys work" explainer in Settings → Security; checked by a test.
- [x] App Review notes written (docs/APP-REVIEW-NOTES.md, copy in Files); owner must attach payment-provider licence documents and decide the reviewer test path.
- [x] Dependency check before each iPhone release build; known high advisories updated.
- [x] Already present, confirmed by reading the code: approval previews, security page with private reporting (Outlook contact kept), strict site protections, full-screen layout, staking screen, address book with checksum, QR scanner.
- [x] Reviewer test path: notes only (owner's choice) — reviewers create a free wallet; no test-network demo.
- [ ] Push alerts for incoming HBAR/tokens and staking rewards — needs an Apple push key from the owner's developer account and a server-side watcher; not started.

## Uploaded safety fixes (Jan 2)
- [x] Confirm code findings and apply compatible signing, secret-screening, budget, schedule-state, backup-gate, slippage, phone and disclosure fixes without modifying wallet encryption/formats.
- [x] Keep Outlook support and separate swap fees as chosen; retain existing shared limits instead of custom counters.
- [x] Verify the final complete regression suite (108 files/617 tests), final targeted checks and real 1280px/320px browser controls.
- [x] Final web build and native SPA packaging both passed after the prerender-only query timer and Swap Max reserve fixes; no native server directory is packaged.
- [x] Deliver the 30-item report with exact statuses, code/test evidence, dependency advisories and manual checks; no claim that all 30 are fixed.
- [ ] New-device schedule reconstruction, exhaustive ambiguous-timeout reconciliation, complete connected-app daily accounting, stronger reset-resistant retry delays and nonce/metadata-proxy CSP migration remain unimplemented; no claim of full readiness.
- [ ] Hosting Visitor analytics and Click tracking remain enabled; owner action required to turn them off.
- [ ] Dependency scan remains non-clean after the supported patch command made no changes; upstream compatible updates are needed for parse5, es-toolkit and the pinned Hiero bn.js copies.
- [ ] Physical native-wallet/biometric, external-wallet and transaction tests still require recoverable test wallets and actual devices. Never use real funds for this check.
- [x] No publication and no deletion of files or chain data; cost was not guaranteed to fit a fixed credit amount.

- [x] New-wallet device code: 6, 8 or 12 digits instead of 12, 16 or 20 (owner request, 2 Jan); backup passphrase stays 12+

## Build fix and status list (Jan 2)
- [x] iPhone builds stopped at the dependency check: safe updates applied, check now blocks only on advisories with a safe update; 15 serious advisories remain waiting on upstream (WalletConnect chain, pinned Vite).
- [x] Sent the owner the 30-item list with current statuses.

## Close the 14 open safety items (Jan 2, owner request "tonight")
- [ ] 13 Rebuild pending schedules on a new device from Hedera
- [ ] 3/7 Reconcile unclear schedule and transaction results against Hedera before any retry
- [ ] 1 Show and allow approval of an existing scheduled action from a DAPP
- [ ] 8 Daily totals across connected apps and scheduled sends
- [ ] 15 Backup gate on every place the account ID is shown for funding
- [ ] 16 Retry delays that survive clearing device state (code length: waiting on owner)
- [ ] 28 12px minimum and narrow-width check on every screen and theme
- [ ] 11 Older monthly schedules: let the owner re-pick the day (lost day cannot be recovered)
- [ ] 5/22 Per-visitor limits — waiting on owner approval of shared counters
- [ ] 20 Visit and click tracking — waiting on owner
- [ ] 10 Fee stays a separate transfer by owner choice; cannot be made all-or-nothing
- [ ] 24 Cleanup stays off; a safe cleanup needs owner approval
- [x] iPhone build failed again at the dependency check: the build machine's older npm marked 5 packages "fix available" that no safe update changes; the check now tries the safe update on a copy and blocks only if it really removes an advisory. Verified with npm 10.9 and npm 11, and it still fails on the old lock file.
- [x] Build stuck in "queued": builds from each save piled up behind retries (not confirmed on GitHub); a new build now cancels older ones.
- [x] 13 Pending payments and the Legacy switch made on another device are found on Hedera and can be cancelled (5 tests).
- [x] 1 An existing schedule a DAPP asks to sign is read from Hedera and shown in full when it is a plain HBAR transfer; anything else stays blocked (2 tests).
- [x] 8 Daily limit now also counts HBAR sent from other devices, connected apps and scheduled payments that ran, read from Hedera (4 tests). Token and NFT amounts still have no daily total.
- [x] 8 Daily limit also counts HBAR sent from other devices, connected apps and scheduled payments that ran, read from Hedera (4 tests). Token and NFT amounts still have no daily total.
- [ ] Pick up later (owner asked to pause for the build): 7 timeouts before a transaction ID exists, 15 other places the account ID is shown, 16 slower retries after wrong codes, 28 other screens at 12px, 11 re-pick day for older monthly schedules. 13, 1 and 8 are not yet checked in a browser.

## Jan 2 evening list (owner request)
- [x] Remove "Security transparency" from the company page; rename "Protect your wallet" to "Support contact"
- [x] Remove Terms section 5 (AI and scheduled actions) and renumber
- [x] Threat model: more depth, positive, no browser-storage bullet
- [x] Five new color themes
- [x] Landscape: Send/Swap/Receive/Buy in one even row
- [x] Loading screen: premium "Powered by Hedera" lockup
- [x] Recovery words: keep them when a wallet is imported by phrase; let an existing wallet add its words so Settings can reveal them
- [x] Email recovery ends with a new device code + biometrics (already how the website flow ends; iPhone waits on emailed codes)
- [ ] Emailed-code login on iPhone: domain configured and code emails prepared; native code-entry screens and end-to-end recovery still need implementation and verification.
- [x] Testnet demo replaces the 0.0.800 demo
- [x] Wallet news removed at the owner’s request; no in-app price alerts or Settings controls.
- [x] Closed-app price alerts dropped at the owner’s request; do not implement.
- [x] Key type choice at creation: ECDSA and Ed25519 supported, with accurate activation instructions.
- [ ] Switching key type afterwards: not built; it rewrites the account key on Hedera and needs a safe, tested migration before implementation.
- [ ] Practice wallet: a real testnet send has not been run (needs faucet HBAR)
- [x] Swipe from the left edge to go back, like iOS (owner, 03:44)

## Current wallet creation and email setup request
- [x] Offer ECDSA and Ed25519 at creation, preserve selected type through saving, and show correct activation instructions; phone/desktop creation and synthetic pending activation checked.
- [x] Remove wallet price alerts and their Settings controls (owner confirmed removal); old preferences cannot restart them, and General checked in the browser.
- [x] Test key choices and alert removal (23 focused checks); explain the sender-domain steps for emailed-code login.
- [x] Replace the outdated GitHub README with a premium, accurate guide to today’s Orion app; local links and artwork verified.
- [x] Clarify email setup: users receive the verification code; the owner verifies Orion’s sending domain, not a recipient mailbox.

## Managed authentication email setup
- [x] Finish managed email dependencies and protected email routes; matching npm/Bun locks installed, and dependency gate passes with 21 upstream warnings.
- [x] Apply Orion styling and include verification codes alongside existing confirmation links; branded support is now the reply/support contact.
- [x] Test email rendering, unsigned-call rejection and preview authorization: 36 focused tests pass; desktop/phone previews and protected endpoints checked in the running app.
- [ ] Sender domain is verified; sending activation waits on publication of the email routes. Native code-entry login remains separate unfinished work.
- [x] Branded contact forwarding: owner completed the Forward Email catch-all to Orion-Digital@outlook.com on January 2; the app already shows only the three branded addresses.
- [ ] Delivery test: send a message from an outside account to support@, privacy@ and security@orion-hedera.app and confirm each lands in Orion-Digital@outlook.com.

## Current visual refinements
- [x] Refine the four smoky themes further with satin dark glass, silver hairlines and quieter selected controls; all four checked in Studio and Settings at phone and desktop sizes, with no horizontal overflow.
- [x] Replace the dock's glass slider with an elegant satin spotlight and fine accent stroke; both dock orientations checked and 38 existing preference/navigation tests pass. Physical-phone rendering not checked; not published.
- [x] Clarify the remaining-safety count: last tracked 15 of the original 30 have unfinished work or accepted limitations; the older report needs a separate verified status refresh, not a subtraction for visual changes or settled choices.
- [x] Replace the four rejected jewel palettes with Midnight Iris, Opal Twilight, Mulberry Silk and Champagne Dusk: smoky complementary two-tone finishes checked at 1280×1800, 538×579 and 390×844, preserving the protected theme palettes.
- [x] Refine the Home dock's sliding glass highlight with softer theme-matched refraction, layered light and restrained magnification; normal/reduced-motion, hover and release navigation checked in the browser, with 38 preference/dock tests passing. Physical iPhone rendering and publication not performed.
- [x] Refine other themes with dark complementary palettes; preserve Velvet Noir, Obsidian Pearl, Default and Dark. Theme selection checked on desktop and phone.
- [x] Match both wallet key-type buttons to ECDSA's size; both selected states checked at desktop, phone and the owner's preview size.
- [x] Keep the unfolded Home chart directly beneath actions when switching to a long NFT list; verified with 24 mock NFTs, with zero change in chart spacing.
- [x] Add Explore testnet wallet to the bottom of Create a wallet; phone navigation and five practice-wallet tests pass.
- [x] Replace the rejected Gold, Jade, Rosé Dusk and Midnight Sapphire palettes with distinct premium dark finishes; all theme choices checked on desktop and phone, preserving Lavender's original fade and protected themes.

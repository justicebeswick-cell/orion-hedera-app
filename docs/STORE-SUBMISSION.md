# Orion — App Store & Google Play Submission Guide (Capacitor)

Orion already includes Capacitor 8 native projects (`ios/` and `android/`) configured in `capacitor.config.ts` (`appId: "app.orionhedera.orion"`, `webDir: "dist-native"`, no `server.url`).

> **Production architecture:** `vite.native.config.ts` generates a local TanStack SPA; `build:native` packages only its client output and downloaded existing artwork into `dist-native`. The original `vite.config.ts` still builds the live web/SSR app. Native API and serialized server-function calls use `https://orion-hedera.app` with exact-origin CORS. Publish the server changes before testing native AI, market feeds and uploads.

> **Existing-installation warning:** Moving from the hosted HTTPS WebView to `capacitor://localhost` changes the browser storage origin. JavaScript in the new local app cannot read the old hosted origin. Back up recovery information before upgrading, restore into the local app when necessary, and re-enroll biometrics after a confirmed unlock. Accessible local legacy copies migrate to SecureStorage only after both active/saved-account read-backs succeed; conflicts or failures keep originals. Never uninstall or clear an existing funded wallet merely to test migration.

> **Offline scope:** Browser checks confirm local startup, artwork, video playback and wallet setup navigation without outside requests. Device-local decryption/signing does not require a hosted page, but fetching balances/quotes, broadcasting transactions, AI and uploads need network access. No physical-device or offline funded transaction was tested.

## 1. What you need to provide before submission

### Developer accounts & signing
- **Apple Developer Program** membership ($99/year) with App Store Connect access.
- **Google Play Console** developer account ($25 one-time) with verified identity.
- **Confirmed Bundle ID / Application ID**: currently `app.orionhedera.orion` in `capacitor.config.ts` (verify ownership in Apple Developer & Google Play before archiving).
- **Signing certificates & keystore**: Apple Distribution certificate + provisioning profile (Xcode automatic signing recommended) and an Android upload keystore (enable Play App Signing in Google Play Console).

### Store listing assets
- **App icon**: 1024×1024 PNG (no alpha channel for iOS App Store), plus Android adaptive icon foreground/background layers.
- **Screenshots**:
  - iOS: 6.9" (or 6.7") iPhone and 13" iPad if supporting iPad.
  - Android: Phone screenshots (16:9 or 9:16), plus 1024×500 Feature Graphic.
- **Plain-English store copy**: reuse the headline and descriptions from `docs/ECOSYSTEM-DIRECTORY-COPY.md`.
- **Public legal & support URLs**:
  - Privacy Policy: `https://orion-hedera.app/privacy` (complete lawyer review before submission)
  - Terms of Service: `https://orion-hedera.app/terms` (complete lawyer review before submission)
  - Support URL: `https://orion-hedera.app/company` (contact: support@orion-hedera.app)
  - Privacy contact: privacy@orion-hedera.app
  - Security URL: `https://orion-hedera.app/security` (contact: security@orion-hedera.app)

### Privacy labels & compliance
- **Apple App Privacy / Google Play Data Safety**:
  - **Private keys & seed phrases**: stored strictly on-device (AES-256-GCM encrypted); never collected or transmitted.
  - **Anonymous product analytics**: optional, opt-out in Settings → General; counts basic UI feature usage only, never tracks wallet addresses, keys, balances, or amounts. If `VITE_ANALYTICS_ENDPOINT` is left unset, events stay local to the device and no analytics leave the app.
  - **Third-party fiat on-ramps**: Banxa, Transak, and Alchemy Pay open in external/provider checkout flows and handle payment and KYC independently.
  - **AI Studio (optional)**: prompts, history and selected images/text attachments are processed by Lovable AI Gateway or a configured direct provider. Requests include a selected public Hedera account ID and saved contact names/account IDs. Likely recovery phrases/raw hex keys are blocked before chat submission; image contents are not scanned for secrets. PDFs are not offered.
- **Apple Export Compliance**: Orion uses standard HTTPS/TLS and local device encryption (exempt under standard encryption rules in most jurisdictions — confirm with your legal counsel when answering the App Store Connect export compliance prompt).
- **Crypto wallet review notes (Apple Guideline 3.1.5 / Google Play Crypto Policy)**:
  - Clarify that Orion is a **non-custodial / self-custody wallet**: Orion never holds user funds, cannot move funds, and does not act as a money transmitter or exchange.
  - Provide a test Hedera account ID (watch-only or empty test wallet) and clear reviewer instructions in App Store Connect / Play Console.

## 2. Deep links (Universal Links & App Links)

Orion payment requests use `https://orion-hedera.app/vault?section=send&to=0.0.x&amount=...&memo=...`.
To make tapping those links open the installed native app directly:
- **iOS Universal Links**: host `/.well-known/apple-app-site-association` on `https://orion-hedera.app` with your Apple Team ID + `app.orionhedera.orion` and path `/vault*`, and add `applinks:orion-hedera.app` under Associated Domains in Xcode.
- **Android App Links**: host `/.well-known/assetlinks.json` on `https://orion-hedera.app` with `app.orionhedera.orion` and your Play App Signing SHA-256 fingerprint, and add an `autoVerify="true"` intent filter for `https://orion-hedera.app/vault` in `android/app/src/main/AndroidManifest.xml`.

## 3. Build & sync commands

### iOS (requires macOS + Xcode)
```sh
npm install
npm run ios:sync
npm run ios:open
```
In Xcode:
1. Select **App → Signing & Capabilities** and choose your Apple Developer team.
2. Verify camera, photo-library read/add and Face ID usage descriptions in `Info.plist`; grant/deny each permission on a physical device.
3. Test on a physical iPhone (Face ID, QR scanner, WalletConnect return, payment deep links).
4. Choose **Product → Archive** and upload to App Store Connect / TestFlight.

### Android (requires Android Studio + JDK 21)
```sh
npm install
npm run android:sync
npm run android:open
```
In Android Studio:
1. Verify `applicationId` (`app.orionhedera.orion`), `versionCode`, and `versionName` in `android/app/build.gradle`.
2. Verify camera permission declaration for QR scanning.
3. Choose **Build → Generate Signed Bundle / APK → Android App Bundle (.aab)**.
4. Upload the `.aab` to Google Play Console (Internal Testing track first, then Production).

## Production review gates

- Both sync scripts build the local native bundle first. Keep `ios/App/App/OrionBiometricVault.swift` and its registration intact.
- The Cross Chain planner is absent by default. `VITE_ENABLE_CROSS_CHAIN=true` is an explicit experimental opt-in, not mainnet authorization; leave it unset for submission.
- `/fonts` is a not-found compatibility URL, with no developer sample screen; the unused MoonPay signing endpoint is removed.
- New credentials require a strong code of at least eight digits or an alphanumeric passphrase of at least eight characters. Existing four/six-digit wallets still unlock and receive an upgrade suggestion.
- Native encrypted active/saved-account blobs use non-synchronized ThisDeviceOnly SecureStorage. Signing algorithms and AES-GCM/Argon2id envelope formats are unchanged.
- Operator copy uses the owner's supplied name, Orion Digital LLC. Incorporation, licensing, export classifications, privacy-label answers and legal adequacy require independent confirmation; no registry details have been invented.
- Apple review may depend on organization enrollment, regional crypto rules and actual functionality, not just Swap wording or local packaging. These changes do not guarantee approval.
- Ready-to-paste App Review Notes live in `docs/APP-REVIEW-NOTES.md`. Every iOS archive runs `npm run audit:deps` and stops on a high or critical advisory that has a safe update. Advisories whose only fix is a breaking change (currently the WalletConnect library chain and the pinned Vite build tool) are printed as warnings and must be re-reviewed before each submission.

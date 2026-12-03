# Orion — App Store & Google Play Submission Guide (Capacitor)

Orion already includes Capacitor 8 native projects (`ios/` and `android/`) configured in `capacitor.config.ts` (`appId: "app.orionhedera.orion"`, `server.url: "https://orion-hedera.app"`).

> **Important architectural note:** As documented in `IOS-SETUP.md`, Orion loads the hosted HTTPS origin (`https://orion-hedera.app`) so server-backed features (AI Studio, exchange rates, uploads) work seamlessly and WebAuthn/localStorage stay origin-bound. Publish your latest web changes on Lovable before testing or archiving native builds.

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
  - Support / Security URL: `https://orion-hedera.app/security` (replace TODO support/security email placeholders first)

### Privacy labels & compliance
- **Apple App Privacy / Google Play Data Safety**:
  - **Private keys & seed phrases**: stored strictly on-device (AES-256-GCM encrypted); never collected or transmitted.
  - **Anonymous product analytics**: optional, opt-out in Settings → General; counts basic UI feature usage only, never tracks wallet addresses, keys, balances, or amounts. If `VITE_ANALYTICS_ENDPOINT` is left unset, events stay local to the device and no analytics leave the app.
  - **Third-party fiat on-ramps**: Banxa, Transak, and Alchemy Pay open in external/provider checkout flows and handle payment and KYC independently.
  - **AI Studio (optional)**: prompts sent to AI Studio are processed by the configured AI gateway; remind users never to paste keys or recovery phrases.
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
2. Verify `NSCameraUsageDescription` (QR scanning) and `NSFaceIDUsageDescription` (biometric approval) in `Info.plist`.
3. Test on a physical iPhone (Face ID, QR scanner, WalletConnect return, payment deep links).
4. Choose **Product → Archive** and upload to App Store Connect / TestFlight.

### Android (requires Android Studio + JDK 21)
```sh
npm install
npx cap sync android
npx cap open android
```
In Android Studio:
1. Verify `applicationId` (`app.orionhedera.orion`), `versionCode`, and `versionName` in `android/app/build.gradle`.
2. Verify camera permission declaration for QR scanning.
3. Choose **Build → Generate Signed Bundle / APK → Android App Bundle (.aab)**.
4. Upload the `.aab` to Google Play Console (Internal Testing track first, then Production).
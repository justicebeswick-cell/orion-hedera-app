# Orion native app

## Architecture

The existing Capacitor 8 iOS and Android projects package a local TanStack SPA from `dist-native`. `vite.native.config.ts` is separate from the unchanged live web/SSR `vite.config.ts`. There is no `server.url`; client API and serialized server-function requests use the shared remote-origin helper with exact-origin CORS. Existing logo/video/company artwork is downloaded into the build output for local use. Market feeds, AI, broadcasts and uploads still require internet.

Encrypted wallet keys and saved encrypted account blobs use Aparajita SecureStorage on native, with iCloud synchronization disabled and ThisDeviceOnly Keychain accessibility. Only decrypted process memory and public markers remain outside that store. Web retains its existing encrypted localStorage fallback. Both accessible legacy blobs must read back correctly before browser copies are removed; failures/conflicts retain originals and block wallet UI. Argon2id, AES-GCM, Hedera signing and envelope versions are unchanged.

The custom `ios/App/App/OrionBiometricVault.swift` plugin is unchanged. It is registered by OrionBridgeViewController, requires current enrolled biometrics and binds the sealed code to the encrypted wallet revision. Do not remove the plugin during sync. Android retains its existing code/WebAuthn biometric path; native Android biometric code enrollment is not newly added.

## On your Mac

1. Install project dependencies and the Xcode/Node versions required by the installed Capacitor platform.
2. Run `npm run ios:sync` (it runs the native build first), then `npm run ios:open`. Do not initialize or add the existing iOS project again.
3. In Xcode verify ownership of bundle ID `app.orionhedera.orion`, choose the Apple team, and validate signing, version/build number and provisioning. No Xcode/iOS SDK or signed archive runs in this Linux environment.
4. Test an unfunded wallet first, with camera/photo grants and denials, code unlock, Face ID enrollment/cancellation, signature approval, wallet switching, rotation and recovery.
5. Archive and upload through Xcode to App Store Connect/TestFlight only after device checks.

## Existing TestFlight upgrade: storage origin changes

The old hosted wrapper used `https://orion-hedera.app`; the bundled iOS app uses `capacitor://localhost`. The new app cannot automatically read the old HTTPS-origin localStorage. Secure an independent recovery backup before upgrading, restore the wallet into the local app if it is absent, verify the same account and re-enroll biometrics after successful code unlock. Do not delete/uninstall a funded wallet for migration testing. Test this transition on a recoverable unfunded wallet before releasing an update to existing users.

Publishing the website cannot add native plugins or replace a locally installed bundle. Pull the source, run the native sync and create a new signed archive for each native change; publish server changes separately before testing remote features.

## Device release checklist

- Verify local cold start, under-four-second splash, reduced motion, folded/unfolded rotation, safe areas, keyboard and Side/Bottom docks.
- Verify native SecureStorage write/read/remove, interrupted migration, conflicting copies, saved-wallet restore and legacy four/six-digit unlock with upgrade prompt.
- Verify custom Face ID/Touch ID binding, cancellation, code fallback and re-enrollment after code rotation; do not use funded wallets for destructive tests.
- Verify QR scanning, photo attachment/save permissions, WalletConnect returns, NFT media upload, universal/app links and haptics.
- Check offline startup separately from network-required chain queries, quotes, broadcasts and AI.
- Leave experimental Cross Chain disabled, complete privacy labels and legal/export/crypto reviews, and supply reviewer steps without recovery secrets.

Local builds and browser checks are not native iOS compilation or Apple approval. Physical device tests, signed archives, TestFlight upload, screenshots and App Store submission remain outstanding.

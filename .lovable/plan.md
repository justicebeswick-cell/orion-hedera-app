# Orion security hardening plan

## Goal and boundaries

Improve Orion’s resilience without changing existing addresses, wallet keys, recovery phrases, encrypted-backup formats or transaction-signing behavior. Do not silently migrate wallets, erase keys or require new accounts for wallet access. This is a quantum-readiness plan, not a claim that Orion is post-quantum secure or immune to future vulnerabilities.

## Phase 1 — Non-disruptive baseline

- Apply compatible dependency patches through the package manager, without forced dependency overrides or changing wallet SDK identity.
- Keep device unlock authority in memory, tied to the active encrypted-wallet revision. An editable browser marker may revoke a session but cannot authorize one.
- Recheck the privacy gate on wallet changes and navigation; keep public pages and watch-only wallets available.
- Run encryption, legacy-wallet, recovery, biometric and transaction regression checks; verify the running application rejects a forged unlock marker.
- Preserve existing auto-lock preferences. A page reload loses in-memory verification and may ask for the existing device code or biometrics again.

## Phase 2 — Close reviewed application findings

### Paid AI access — keep public access

The completed deep scan identified a publicly callable image-generation endpoint billed to the owner. Inspect the other paid AI paths under the same access policy, not just image generation.

The owner chose to keep public AI access, with the disclosed limitation that unauthorized AI spending cannot be fully prevented. Keep the existing experience and leave the critical spending finding active; this choice is not a fix. Do not introduce wallet verification or app-account sign-in silently.

If the owner later changes this decision, enforce verified caller access inside every affected paid handler and test denied and permitted requests. Wallet verification must prove possession without sending private keys, recovery words or device codes. An account ID, Origin header or browser flag is not proof of identity.

### Studio instructions

Two scan warnings describe the same custom-agent instruction boundary. Review them together: keep user-authored job descriptions as lower-trust request content rather than server-owned authority, retain code-enforced wallet permissions and unsigned send drafts, and exercise hostile requests through the Studio handler. Preserve current models and custom-agent functionality.

### Privacy-lock limitation

The marker-only bypass is mitigated by Phase 1. The gate is device-local privacy protection, not a server authorization boundary: Hedera balances and transactions are public, and a compromised browser/device can alter preferences or application code. Do not claim the entire financial-data exposure finding is eliminated by a memory-only flag.

## Phase 3 — Supply chain and independent assurance

- The follow-up dependency scan still reports critical/high wallet-library advisories: installed SDKs pin vulnerable protobuf and transport packages. Do not force patched copies into incompatible declaring ranges.
- Evaluate an official compatible SDK/WalletConnect upgrade, keeping the same SDK class family for connected-wallet signing. Verify recovery derivation, serialized transactions, send/swap/staking behavior and both signing modes before changing these dependencies.
- A WebSocket advisory also remains after the package-manager update; inspect exact versions pinned by upstream consumers and patch those consumers only with supported releases.
- Arrange an independent wallet-focused penetration test and cryptographic review, including native biometric storage, recovery and transaction approval.
- Establish release-time dependency and secret scans, reproducible signed native releases, privacy-safe incident diagnostics and an incident-response/revocation procedure. External audit and signed native-release verification need independent reviewers and the owner’s distribution environment.

## Phase 4 — Post-quantum readiness

- Verify current official Hedera protocol, SDK and WalletConnect support before selecting a migration mechanism.
- Continue using established authenticated encryption and device protections; do not add speculative cryptography to live signing or backups.
- Evaluate standardized hybrid key exchange only where an actual remote key exchange exists and the hosting platform supports it; verify deployed transport rather than claiming a setting provides post-quantum protection.
- Once the chain and compatible tooling support quantum-resistant signing, design an explicit owner-approved account-key migration with recovery checks, signed approval and on-chain confirmation. Never report success from a local state change alone.

## Verification and status

Phase 1 patches and privacy-lock changes are present in preview. Browser checks exercised forged-marker rejection, public-page access and watch-only demo entry. Legacy encryption and the existing regression suite pass; the additional privacy-gate cases are checked before commit. No funds moved, no real wallet material used, and physical iPhone/native releases were not tested. Nothing from this hardening turn has been published.

Public AI access is retained by the owner’s choice. Remaining pinned advisories, Studio instruction review and independent audit work remain open; security scan findings are not dismissed simply because part of their attack path was mitigated. All 253 regression checks pass, including the privacy-lock requirement.

## Cross Chain — isolated testing and mainnet preparation

The owner requested both a dedicated Cross Chain testnet section and preparation for mainnet. Add a visible Cross Chain testnet shortcut while preserving the existing five-item dock and wallet operations. The latest request approves route exploration, live testnet wallet inspection, receipt tracking and a clearly simulated transfer walkthrough.

Start with read-only Hedera testnet observations and the documented CLPRouter contract record, plus an explicitly external demo for route exploration. Neither a mirror response nor a deployed contract proves CLPR channel liveness or settlement success. Do not connect Orion’s mainnet wallet or expose signing controls here.

CLPRouter’s source documentation identifies testnet-only use, no independent audit, return-proof limitations and incomplete settlement. Native test-wallet operations need current supported APIs, validated deployments/channels, an isolated signer and end-to-end proof/receipt/refund verification. Real-value mainnet activation additionally requires verified mainnet support, independent security review and explicit approval. No launch date is assumed.

### Mainnet launch gates — all required, no automatic activation

1. Confirm official CLPR support for the intended mainnet networks and supported SDKs; record first-party deployment addresses, code hashes, versions and upgrade/admin controls. A third-party demo or testnet deployment is not official mainnet support.
2. Obtain an independent audit covering the deployed protocol, router, relayers, settlement and refunds; verify remediation against the exact deployed versions.
3. Prove continuous channel/proof updates, expiry handling, return receipts, settlement and refunds with separate test wallets. Test dropped messages, unavailable relayers, duplicate delivery, stale quotes and failed destination execution. Never show delivered as settled without the origin receipt.
4. Define asset availability, fee/slippage caps, recipient validation, network checks and explicit approval previews. Keep test identities, endpoints, tokens and signing separate from existing Orion wallets; do not migrate keys, recovery or backups.
5. Review incident response, route-disable controls and monitoring that cannot authorize payments. Verify both signing modes and recovery regressions before requesting owner approval.
6. Enable only reviewed routes after explicit approval; keep mainnet execution absent until these gates are evidenced. Do not auto-enable on a date, remote status or successful mirror response.

### Security follow-up boundaries

Studio custom jobs and contact names must remain user-context data, not trusted instructions. Permission checks run in the tool handler as well as the advertised tool list. Public AI access remains the owner’s explicit choice; spending exposure is not fixed by prompt separation.

The registry currently lists @hashgraph/sdk 2.81.0 with exact vulnerable transport/protobuf pins. WalletConnect 2.1.3 requires @hiero-ledger/sdk exactly 2.79.0; a newer Hiero SDK alone would violate that compatibility contract. The supported recursive patch command made no changes. Keep dependency findings active until supported upstream upgrades pass recovery, serialization and both signer regressions; do not force overrides or claim these advisories resolved.
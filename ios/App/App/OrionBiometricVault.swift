import Capacitor
import Foundation
import LocalAuthentication
import Security
import UIKit

private struct OrionBiometricSeal: Codable {
    let code: String
    let binding: String
}

private enum OrionBiometricError: LocalizedError {
    case unavailable
    case cancelled
    case interrupted
    case lockedOut
    case authenticationFailed
    case failed(Int)
    case invalidSeal

    var errorDescription: String? {
        switch self {
        case .unavailable:
            return "Set up Face ID or Touch ID in iPhone Settings, then try again."
        case .cancelled:
            return "Biometric setup cancelled. Your device code still works."
        case .interrupted:
            return "Face ID or Touch ID was interrupted. Tap the fingerprint key to try again."
        case .lockedOut:
            return "Face ID or Touch ID is locked after too many tries. Lock your iPhone, unlock it with its passcode, then try again."
        case .authenticationFailed:
            return "Face ID or Touch ID could not be verified. Try again or use your device code."
        case .failed(let code):
            return "Face ID or Touch ID could not be verified (code \(code)). Try again or use your device code."
        case .invalidSeal:
            return "Biometric unlock needs to be set up again. Use your device code, then retry in Settings."
        }
    }
}

/// Stores the verified device code only in a biometric-protected, non-syncing Keychain item.
/// The wallet's encrypted key remains in its existing device-local storage.
@objc(OrionBiometricVault)
public final class OrionBiometricVault: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "OrionBiometricVault"
    public let jsName = "OrionBiometricVault"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "enroll", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise)
    ]

    private let service = "app.orionhedera.orion.biometric-vault"
    private let account = "device-code"

    private var baseQuery: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecAttrSynchronizable as String: false
        ]
    }

    @objc func enroll(_ call: CAPPluginCall) {
        guard let code = call.getString("code"), !code.isEmpty,
              let binding = call.getString("binding"), !binding.isEmpty else {
            call.reject("Save and verify this wallet's device code before enabling biometric unlock.")
            return
        }

        // Enrollment must also wait for the app to be frontmost; otherwise iOS can
        // reject the preflight immediately without ever showing the biometric prompt.
        whenActive { [weak self] in
            guard let self else { return }
            self.authenticate(reason: "Use Face ID or Touch ID to enable Orion biometric unlock") { result in
                switch result {
                case .failure(let error):
                    call.reject(error.localizedDescription)
                case .success:
                    self.store(OrionBiometricSeal(code: code, binding: binding), call: call)
                }
            }
        }
    }

    private func store(_ seal: OrionBiometricSeal, call: CAPPluginCall) {
        guard let data = try? JSONEncoder().encode(seal) else {
            call.reject("Biometric unlock could not be saved. Try again.")
            return
        }

        var accessError: Unmanaged<CFError>?
        guard let accessControl = SecAccessControlCreateWithFlags(
            nil,
            kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
            .biometryCurrentSet,
            &accessError
        ) else {
            call.reject("Secure biometric storage is unavailable on this iPhone. Your device code still works.")
            return
        }

        // Replace only after successful authentication, preserving an existing enrollment on cancellation.
        let deleteStatus = SecItemDelete(baseQuery as CFDictionary)
        guard deleteStatus == errSecSuccess || deleteStatus == errSecItemNotFound else {
            reject(call, status: deleteStatus)
            return
        }

        var query = baseQuery
        query[kSecAttrAccessControl as String] = accessControl
        query[kSecAttrLabel as String] = "Orion biometric wallet unlock"
        query[kSecValueData as String] = data

        let status = SecItemAdd(query as CFDictionary, nil)
        guard status == errSecSuccess else {
            reject(call, status: status)
            return
        }
        call.resolve()
    }

    @objc func unlock(_ call: CAPPluginCall) {
        // iOS refuses a biometric prompt requested before the app is frontmost, so wait for that first.
        whenActive { [weak self] in
            guard let self else { return }
            let context = LAContext()
            context.localizedFallbackTitle = ""
            context.localizedCancelTitle = "Cancel"
            context.localizedReason = "Use Face ID or Touch ID to unlock Orion"
            context.touchIDAuthenticationAllowableReuseDuration = 0

            var availabilityError: NSError?
            guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &availabilityError) else {
                call.reject(self.mappedError(availabilityError).localizedDescription)
                return
            }

            // Ask explicitly, as enrollment does, then read the protected item with the approved context.
            context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "Use Face ID or Touch ID to unlock Orion") { [weak self] success, error in
                guard let self else { return }
                guard success else {
                    call.reject(self.mappedError(error as? NSError).localizedDescription)
                    return
                }
                self.readSeal(context: context, call: call)
            }
        }
    }

    /// Runs off the main thread: the Keychain still enforces the current biometric set for this context.
    private func readSeal(context: LAContext, call: CAPPluginCall) {
        var query = baseQuery
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        query[kSecUseAuthenticationContext as String] = context

        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess else {
            reject(call, status: status)
            return
        }
        guard let data = item as? Data,
              let seal = try? JSONDecoder().decode(OrionBiometricSeal.self, from: data),
              !seal.code.isEmpty, !seal.binding.isEmpty else {
            call.reject(OrionBiometricError.invalidSeal.localizedDescription)
            return
        }

        call.resolve(["code": seal.code, "binding": seal.binding])
    }

    private func whenActive(attempt: Int = 0, _ work: @escaping () -> Void) {
        DispatchQueue.main.async { [weak self] in
            if UIApplication.shared.applicationState == .active || attempt >= 20 {
                work()
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
                self?.whenActive(attempt: attempt + 1, work)
            }
        }
    }

    @objc func remove(_ call: CAPPluginCall) {
        let status = SecItemDelete(baseQuery as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            reject(call, status: status)
            return
        }
        call.resolve()
    }

    private func authenticate(reason: String, completion: @escaping (Result<Void, Error>) -> Void) {
        let context = LAContext()
        context.localizedFallbackTitle = ""
        context.localizedCancelTitle = "Cancel"
        context.touchIDAuthenticationAllowableReuseDuration = 0

        var availabilityError: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &availabilityError) else {
            completion(.failure(mappedError(availabilityError)))
            return
        }

        context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason) { [weak self] success, error in
            guard let self else { return }
            let finish = {
                if success {
                    completion(.success(()))
                } else {
                    completion(.failure(self.mappedError(error as? NSError)))
                }
            }
            if Thread.isMainThread {
                finish()
            } else {
                DispatchQueue.main.async(execute: finish)
            }
        }
    }

    private func mappedError(_ error: NSError?) -> Error {
        guard let error else { return OrionBiometricError.authenticationFailed }
        if error.domain == LAError.errorDomain {
            switch LAError.Code(rawValue: error.code) {
            case .userCancel:
                return OrionBiometricError.cancelled
            case .systemCancel, .appCancel, .notInteractive:
                return OrionBiometricError.interrupted
            case .biometryLockout:
                return OrionBiometricError.lockedOut
            case .biometryNotAvailable, .biometryNotEnrolled, .passcodeNotSet:
                return OrionBiometricError.unavailable
            default:
                return OrionBiometricError.failed(error.code)
            }
        }
        return OrionBiometricError.failed(error.code)
    }

    private func reject(_ call: CAPPluginCall, status: OSStatus, error: NSError? = nil) {
        switch status {
        case errSecUserCanceled:
            call.reject("Biometric check cancelled. Your device code still works.")
        case errSecItemNotFound:
            call.reject(OrionBiometricError.invalidSeal.localizedDescription)
        case errSecAuthFailed:
            call.reject(OrionBiometricError.failed(Int(status)).localizedDescription)
        case errSecInteractionNotAllowed:
            call.reject("Unlock your iPhone, then try biometric setup again.")
        default:
            if let error {
                call.reject(mappedError(error).localizedDescription)
            } else {
                call.reject("Biometric secure storage failed (status \(status)). Try again or use your device code.")
            }
        }
    }
}

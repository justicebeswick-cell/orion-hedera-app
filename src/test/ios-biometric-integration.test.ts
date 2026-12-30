import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const projectFile = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const plugin = projectFile('ios/App/App/OrionBiometricVault.swift');
const scene = projectFile('ios/App/App/SceneDelegate.swift');
const storyboard = projectFile('ios/App/App/Base.lproj/Main.storyboard');
const project = projectFile('ios/App/App.xcodeproj/project.pbxproj');
const plist = projectFile('ios/App/App/Info.plist');

describe('iOS biometric native integration', () => {
  it('compiles and registers the plugin used by the web biometric bridge', () => {
    expect(plugin).toContain('@objc(OrionBiometricVault)');
    expect(plugin).toContain('public let jsName = "OrionBiometricVault"');
    expect(plugin).toContain('CAPPluginMethod(name: "enroll"');
    expect(plugin).toContain('CAPPluginMethod(name: "unlock"');
    expect(plugin).toContain('CAPPluginMethod(name: "remove"');
    expect(plugin).toContain('SecItemDelete(baseQuery as CFDictionary)');
    expect(plugin).toContain('SecItemAdd(query as CFDictionary, nil)');
    expect(scene).toContain('bridge?.registerPluginInstance(OrionBiometricVault())');
    expect(scene).toContain('hostWindow.rootViewController = OrionBridgeViewController()');
    expect(scene).toContain('!(hostWindow.rootViewController is OrionBridgeViewController)');
    expect(storyboard).toContain('customClass="OrionBridgeViewController"');
    expect(storyboard).toContain('customModule="App"');
    expect(storyboard).not.toContain('customClass="CAPBridgeViewController"');
    expect(project.match(/OrionBiometricVault\.swift in Sources/g)).toHaveLength(2);
  });

  it('declares Face ID permission and requires the current biometric set without device passcode fallback', () => {
    expect(plist).toContain('<key>NSFaceIDUsageDescription</key>');
    expect(plugin).toContain('kSecAttrAccessibleWhenUnlockedThisDeviceOnly');
    expect(plugin).toContain('.biometryCurrentSet');
    expect(plugin).not.toContain('.devicePasscode');
    expect(plugin).toContain('kSecAttrSynchronizable as String: false');
  });

  it('uses Apple biometric authentication for Touch ID as well as Face ID', () => {
    expect(plugin).toContain('.deviceOwnerAuthenticationWithBiometrics');
    expect(plugin).not.toContain('.faceID');
    expect(plugin).toContain('Use Face ID or Touch ID to unlock Orion');
    expect(plugin).toContain('context.localizedReason = "Use Face ID or Touch ID to unlock Orion"');
  });

  it('waits until the app is frontmost before starting Face ID enrollment', () => {
    const enroll = plugin.slice(plugin.indexOf('@objc func enroll'), plugin.indexOf('private func store'));
    expect(enroll).toContain('whenActive {');
    expect(enroll.indexOf('whenActive {')).toBeLessThan(enroll.indexOf('self.authenticate('));
  });

  it('waits until the app is frontmost and asks for biometrics before reading the protected code', () => {
    const unlock = plugin.slice(plugin.indexOf('@objc func unlock'), plugin.indexOf('private func readSeal'));
    expect(unlock).toContain('whenActive {');
    expect(unlock.indexOf('context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics')).toBeGreaterThan(0);
    expect(unlock).not.toContain('SecItemCopyMatching');
    expect(plugin).toContain('UIApplication.shared.applicationState == .active');
    expect(plugin).toContain('query[kSecUseAuthenticationContext as String] = context');
    expect(plugin).toContain('case .biometryLockout:');
  });

  it('calls the private reject helper with a status so the plugin still compiles', () => {
    const helperCalls = plugin.split('\n').filter((line) => /\breject\(call,/.test(line));
    expect(helperCalls.length).toBeGreaterThan(0);
    expect(helperCalls.every((line) => line.includes('status:'))).toBe(true);
  });

  it('supports every orientation on iPhone and iPad so a wide inner display is not letterboxed', () => {
    const appDelegate = projectFile('ios/App/App/AppDelegate.swift');
    for (const orientation of [
      'UIInterfaceOrientationPortrait',
      'UIInterfaceOrientationPortraitUpsideDown',
      'UIInterfaceOrientationLandscapeLeft',
      'UIInterfaceOrientationLandscapeRight',
    ]) {
      expect(plist).toContain(orientation);
    }
    expect(plist).not.toContain('UIRequiresFullScreen');
    expect(appDelegate).toContain('return .all');
    expect(scene).not.toContain('supportedInterfaceOrientations');
    expect(project).toContain('PrivacyInfo.xcprivacy in Resources');
  });
});

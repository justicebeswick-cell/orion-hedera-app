import { afterEach, expect, it } from "vitest";
import { getSecurityPreferences, saveSecurityPreferences, SECURITY_DEFAULTS } from "@/lib/security-preferences";

afterEach(() => localStorage.clear());

it("defaults auto-lock to 5 minutes when preferences are unset", () => {
  expect(SECURITY_DEFAULTS.autoLock).toBe(5);
  expect(getSecurityPreferences().autoLock).toBe(5);
});

it("keeps an explicit Off choice after the default changed", () => {
  localStorage.setItem("aurion.security.preferences", JSON.stringify({ autoLock: 0 }));
  expect(getSecurityPreferences().autoLock).toBe(0);
  saveSecurityPreferences({ hideBalance: true });
  expect(getSecurityPreferences().autoLock).toBe(0);
});

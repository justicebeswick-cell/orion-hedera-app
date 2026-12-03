export type TipId = "send" | "stake" | "schedule";

export type OnboardingState = {
  dismissed: TipId[];
  skippedAll: boolean;
};

export const ONBOARDING_KEY = "orion.onboarding.v1";
const EVENT_NAME = "orion:onboarding";
const EMPTY: OnboardingState = { dismissed: [], skippedAll: false };
const VALID_TIPS = new Set<TipId>(["send", "stake", "schedule"]);

export function readOnboarding(): OnboardingState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    const dismissed = Array.isArray(parsed.dismissed)
      ? parsed.dismissed.filter((item): item is TipId => typeof item === "string" && VALID_TIPS.has(item as TipId))
      : [];
    return { dismissed: Array.from(new Set(dismissed)), skippedAll: parsed.skippedAll === true };
  } catch {
    return EMPTY;
  }
}

function writeOnboarding(next: OnboardingState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT_NAME));
  } catch {
    /* storage unavailable */
  }
}

export function isTipVisible(tip: TipId, state: OnboardingState = readOnboarding()): boolean {
  return !state.skippedAll && !state.dismissed.includes(tip);
}

export function dismissTip(tip: TipId): OnboardingState {
  const current = readOnboarding();
  if (current.dismissed.includes(tip)) return current;
  const next: OnboardingState = { ...current, dismissed: [...current.dismissed, tip] };
  writeOnboarding(next);
  return next;
}

export function skipAllTips(): OnboardingState {
  const current = readOnboarding();
  const next: OnboardingState = { ...current, skippedAll: true };
  writeOnboarding(next);
  return next;
}

export function subscribeOnboarding(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onChange = () => listener();
  window.addEventListener(EVENT_NAME, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT_NAME, onChange);
    window.removeEventListener("storage", onChange);
  };
}
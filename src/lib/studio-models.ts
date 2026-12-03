export type StudioProvider = "openai" | "anthropic" | "google" | "xai";

export type StudioModelId =
  | "openai/gpt-6.2-sol"
  | "openai/gpt-6.2-astra"
  | "anthropic/claude-opus-5-5"
  | "anthropic/claude-sonnet-5-5"
  | "google/gemini-4-carbon"
  | "google/gemini-4-neon"
  | "xai/grok-4";

export interface StudioModel {
  id: StudioModelId;
  provider: StudioProvider;
  providerLabel: string;
  name: string;
  shortName: string;
  tagline: string;
  builtIn: boolean;
}

export const STUDIO_MODELS: readonly StudioModel[] = [
  {
    id: "openai/gpt-6.2-sol",
    provider: "openai",
    providerLabel: "ChatGPT",
    name: "GPT-6.2 Sol",
    shortName: "GPT-6.2",
    tagline: "Everyday frontier reasoning & wallet actions",
    builtIn: true,
  },
  {
    id: "openai/gpt-6.2-astra",
    provider: "openai",
    providerLabel: "ChatGPT",
    name: "GPT-6.2 Astra",
    shortName: "GPT-6.2 Astra",
    tagline: "Deep research & complex reasoning",
    builtIn: true,
  },
  {
    id: "anthropic/claude-opus-5-5",
    provider: "anthropic",
    providerLabel: "Claude",
    name: "Claude Opus 5.5",
    shortName: "Opus 5.5",
    tagline: "Flagship writing, nuance & agentic tasks",
    builtIn: true,
  },
  {
    id: "anthropic/claude-sonnet-5-5",
    provider: "anthropic",
    providerLabel: "Claude",
    name: "Claude Sonnet 5.5",
    shortName: "Sonnet 5.5",
    tagline: "Fast, crisp everyday coding & analysis",
    builtIn: true,
  },
  {
    id: "google/gemini-4-carbon",
    provider: "google",
    providerLabel: "Gemini",
    name: "Gemini 4 Carbon",
    shortName: "Gemini 4",
    tagline: "Deep finance, strategy & long-context work",
    builtIn: true,
  },
  {
    id: "google/gemini-4-neon",
    provider: "google",
    providerLabel: "Gemini",
    name: "Gemini 4 Neon",
    shortName: "Gemini 4 Neon",
    tagline: "Ultra-fast frontier multimodal assistant",
    builtIn: true,
  },
  {
    id: "xai/grok-4",
    provider: "xai",
    providerLabel: "Grok",
    name: "Grok 4",
    shortName: "Grok 4",
    tagline: "xAI's flagship · connect xAI key to activate",
    builtIn: false,
  },
] as const;

export const STUDIO_PROVIDERS: readonly { id: StudioProvider; label: string }[] = [
  { id: "openai", label: "ChatGPT" },
  { id: "anthropic", label: "Claude" },
  { id: "google", label: "Gemini" },
  { id: "xai", label: "Grok" },
] as const;

export const DEFAULT_STUDIO_MODEL: StudioModelId = "openai/gpt-6.2-sol";
const MODEL_KEY = "aurion.studio.model";

export function isStudioModelId(value: unknown): value is StudioModelId {
  return typeof value === "string" && STUDIO_MODELS.some((m) => m.id === value);
}

export function getStudioModel(id?: string | null): StudioModel {
  return STUDIO_MODELS.find((m) => m.id === id) ?? STUDIO_MODELS[0]!;
}

export function getSavedStudioModel(): StudioModelId {
  if (typeof window === "undefined") return DEFAULT_STUDIO_MODEL;
  try {
    const raw = localStorage.getItem(MODEL_KEY);
    return isStudioModelId(raw) ? raw : DEFAULT_STUDIO_MODEL;
  } catch {
    return DEFAULT_STUDIO_MODEL;
  }
}

export function saveStudioModel(id: StudioModelId) {
  try {
    localStorage.setItem(MODEL_KEY, id);
  } catch {
    /* Storage may be unavailable. */
  }
}
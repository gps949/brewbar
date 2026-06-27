import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface AiConfig {
  protocol: "anthropic" | "openai";
  baseURL: string;
  model: string;
  apiKey: string;
}

/** Where the single-user AI config lives. */
const CONFIG_PATH = `${process.env.HOME ?? "."}/.config/brewbar/ai.json`;

/** Sensible default when nothing has been configured yet. */
export const DEFAULT_AI_CONFIG: AiConfig = {
  protocol: "openai",
  baseURL: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  apiKey: "",
};

/** Read the persisted config, or null if it's absent / invalid. */
export function loadAiConfig(): AiConfig | null {
  try {
    const parsed = JSON.parse(readFileSync(CONFIG_PATH, "utf8")) as Partial<AiConfig>;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.protocol !== "anthropic" && parsed.protocol !== "openai") return null;
    return {
      protocol: parsed.protocol,
      baseURL: typeof parsed.baseURL === "string" ? parsed.baseURL : DEFAULT_AI_CONFIG.baseURL,
      model: typeof parsed.model === "string" ? parsed.model : DEFAULT_AI_CONFIG.model,
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
    };
  } catch {
    return null;
  }
}

/**
 * Merge `partial` over the existing config (or defaults) and persist it.
 * An empty/omitted apiKey keeps the previously stored key.
 */
export function saveAiConfig(partial: Partial<AiConfig>): AiConfig {
  const existing = loadAiConfig() ?? DEFAULT_AI_CONFIG;
  const next: AiConfig = {
    protocol: partial.protocol ?? existing.protocol,
    baseURL: partial.baseURL ?? existing.baseURL,
    model: partial.model ?? existing.model,
    apiKey: partial.apiKey ? partial.apiKey : existing.apiKey,
  };
  // The file holds an API key — keep it owner-only (dir 0700, file 0600), and
  // re-chmod in case it already existed with looser permissions.
  mkdirSync(dirname(CONFIG_PATH), { recursive: true, mode: 0o700 });
  writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), { encoding: "utf8", mode: 0o600 });
  try {
    chmodSync(CONFIG_PATH, 0o600);
  } catch {
    /* best-effort on platforms without POSIX perms */
  }
  return next;
}

import { create } from "zustand";
import type { ProviderId } from "@brewbar/shared";

export type Theme = "light" | "dark" | "system";
export type Density = "comfortable" | "compact";
export type Locale = "en" | "zh";

interface UiState {
  theme: Theme;
  density: Density;
  locale: Locale;
  provider: ProviderId;
  consoleOpen: boolean;
  activeJobId: string | null;
  setTheme: (t: Theme) => void;
  setDensity: (d: Density) => void;
  setLocale: (l: Locale) => void;
  setProvider: (p: ProviderId) => void;
  setConsoleOpen: (open: boolean) => void;
  focusJob: (id: string | null) => void;
}

function persisted<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function applyTheme(theme: Theme) {
  const dark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export const useUiStore = create<UiState>((set) => ({
  theme: persisted<Theme>("brewbar.theme", "system"),
  density: persisted<Density>("brewbar.density", "comfortable"),
  locale: persisted<Locale>("brewbar.locale", navigator.language.startsWith("zh") ? "zh" : "en"),
  provider: persisted<ProviderId>("brewbar.provider", "brew"),
  consoleOpen: false,
  activeJobId: null,
  setTheme: (theme) => {
    localStorage.setItem("brewbar.theme", JSON.stringify(theme));
    applyTheme(theme);
    set({ theme });
  },
  setDensity: (density) => {
    localStorage.setItem("brewbar.density", JSON.stringify(density));
    set({ density });
  },
  setLocale: (locale) => {
    localStorage.setItem("brewbar.locale", JSON.stringify(locale));
    set({ locale });
  },
  setProvider: (provider) => {
    localStorage.setItem("brewbar.provider", JSON.stringify(provider));
    set({ provider });
  },
  setConsoleOpen: (consoleOpen) => set({ consoleOpen }),
  focusJob: (activeJobId) => set({ activeJobId, consoleOpen: activeJobId ? true : false }),
}));

/** Call once at startup to apply the persisted theme. */
export function initTheme() {
  applyTheme(useUiStore.getState().theme);
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (useUiStore.getState().theme === "system") applyTheme("system");
  });
}

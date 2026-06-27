// Environment variables injected into every brew invocation to keep output
// parseable and prevent the CLI from ever hanging on a prompt.

const BASE: Record<string, string> = {
  HOMEBREW_NO_AUTO_UPDATE: "1",
  HOMEBREW_NO_ENV_HINTS: "1",
  HOMEBREW_NO_INSTALL_CLEANUP: "1",
  HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK: "1",
  HOMEBREW_NO_ANALYTICS: "1",
};

const NON_INTERACTIVE: Record<string, string> = {
  HOMEBREW_NO_COLOR: "1",
  HOMEBREW_NO_EMOJI: "1",
};

export interface BrewEnvOptions {
  /** PTY mode keeps color/emoji so the terminal renders faithfully. */
  pty?: boolean;
  /** Re-enable the installed-dependents check (Settings opt-out). */
  dependentsCheck?: boolean;
  /** Allow analytics (Settings opt-in). */
  analytics?: boolean;
}

/**
 * Build the brew env overlay. Caller spreads this over process.env.
 */
export function brewEnv(opts: BrewEnvOptions = {}): Record<string, string> {
  const env: Record<string, string> = { ...BASE };
  if (!opts.pty) Object.assign(env, NON_INTERACTIVE);
  if (opts.dependentsCheck) delete env.HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK;
  if (opts.analytics) delete env.HOMEBREW_NO_ANALYTICS;
  return env;
}

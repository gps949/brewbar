import { existsSync } from "node:fs";

export interface BrewLocation {
  /** Absolute path to the brew binary. */
  path: string;
  /** HOMEBREW_PREFIX, e.g. /opt/homebrew. */
  prefix: string;
  arch: "arm64" | "x86_64" | "unknown";
  /** All brew binaries found (for multi-prefix awareness). */
  all: string[];
}

export interface LocateDeps {
  exists: (path: string) => boolean;
  which: (cmd: string) => string | null;
  env: Record<string, string | undefined>;
}

const APPLE_SILICON = "/opt/homebrew/bin/brew";
const INTEL = "/usr/local/bin/brew";

function prefixForPath(path: string): { prefix: string; arch: BrewLocation["arch"] } {
  if (path.startsWith("/opt/homebrew")) return { prefix: "/opt/homebrew", arch: "arm64" };
  if (path.startsWith("/usr/local")) return { prefix: "/usr/local", arch: "x86_64" };
  // Derive prefix as the grandparent of bin/brew.
  const prefix = path.replace(/\/bin\/brew$/, "");
  return { prefix: prefix || "/", arch: "unknown" };
}

/**
 * Locate the brew binary. Probe order:
 *   1. $HOMEBREW_PREFIX/bin/brew
 *   2. /opt/homebrew/bin/brew (Apple Silicon)
 *   3. /usr/local/bin/brew (Intel/Rosetta)
 *   4. `which brew`
 * Records every binary found in `all` for multi-prefix support, but returns
 * the architecture-native one as primary.
 */
export function locateBrew(deps: LocateDeps = defaultDeps): BrewLocation | null {
  const candidates: string[] = [];

  const prefixEnv = deps.env.HOMEBREW_PREFIX;
  if (prefixEnv) candidates.push(`${prefixEnv}/bin/brew`);
  candidates.push(APPLE_SILICON, INTEL);

  const fromWhich = deps.which("brew");
  if (fromWhich) candidates.push(fromWhich);

  const found: string[] = [];
  for (const c of candidates) {
    if (deps.exists(c) && !found.includes(c)) found.push(c);
  }
  if (found.length === 0) return null;

  // Prefer the host architecture's native prefix.
  const isArm = process.arch === "arm64";
  const primary =
    found.find((p) => (isArm ? p.startsWith("/opt/homebrew") : p.startsWith("/usr/local"))) ??
    found[0]!;

  const { prefix, arch } = prefixForPath(primary);
  return { path: primary, prefix, arch, all: found };
}

const defaultDeps: LocateDeps = {
  exists: (p) => existsSync(p),
  which: (cmd) => Bun.which(cmd),
  env: process.env,
};

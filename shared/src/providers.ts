// Multi-package-manager support. brew is one provider; npm/pip/cargo/go are
// others. All manage GLOBAL CLI tools (the Homebrew-like use case), sharing
// the same generic verbs.

export type ProviderId = "brew" | "npm" | "pip" | "cargo" | "go" | "bun" | "pnpm" | "gem";
export type NonBrewProvider = Exclude<ProviderId, "brew">;

/** Runtime list of the non-brew providers (for cache-key expansion / invalidation). */
export const NON_BREW_PROVIDERS: NonBrewProvider[] = ["npm", "pnpm", "bun", "pip", "gem", "cargo", "go"];

/** Generic actions every provider supports (brew also has its own richer set). */
export type GenericAction = "install" | "uninstall" | "upgrade" | "upgrade-all";

export interface ProviderMeta {
  id: ProviderId;
  label: string;
  /** The tool is installed and usable. */
  available: boolean;
  version: string | null;
  bin: string | null;
  /** What scope this provider manages (informational for the UI). */
  scope: string;
  /** Generic actions this provider supports. */
  actions: GenericAction[];
  /** Whether this provider can report outdated packages. */
  canOutdated: boolean;
  /** Whether this provider supports catalog search. */
  canSearch: boolean;
  /** OSV ecosystem for CVE scanning, or null if unsupported. */
  osvEcosystem: string | null;
  /**
   * Configured package source/registry URL (npm registry, PyPI index, gem
   * source, cargo registry, Go proxy). brew uses taps instead, so this is null
   * for brew — it is the cross-manager analogue of a Homebrew tap.
   */
  source: string | null;
}

/**
 * Rich, on-demand detail for a single non-brew package — the generic analogue
 * of brew's package detail. Fields are best-effort: null when the toolchain
 * can't supply them offline.
 */
export interface PackageDetail {
  id: string;
  provider: ProviderId;
  displayName: string;
  description: string | null;
  homepage: string | null;
  repository: string | null;
  installedVersion: string | null;
  latestVersion: string | null;
  /** Disk footprint in bytes, or null if not measurable. */
  sizeBytes: number | null;
  /** Registry/index/proxy this package is sourced from. */
  source: string | null;
}

export interface CveVuln {
  id: string;
  aliases: string[];
  summary: string;
  severity: "critical" | "high" | "medium" | "low" | "unknown";
  fixed: string | null;
  url: string;
}

export interface CveFinding {
  packageId: string;
  installed: string;
  vulns: CveVuln[];
}

export interface CveScan {
  provider: ProviderId;
  scannable: boolean;
  scannedCount: number;
  findings: CveFinding[];
  error?: string;
}

/** An outdated package reported by a provider. */
export interface OutdatedRow {
  id: string;
  name: string;
  installed: string;
  latest: string;
}

/** A generic request to a provider (non-brew). */
export interface GenericRequest {
  provider: NonBrewProvider;
  action: GenericAction;
  ids?: string[];
}

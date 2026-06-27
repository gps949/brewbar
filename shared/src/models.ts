// Domain models mirroring real `brew` JSON output (see spec Appendix A).
// Captured from Homebrew 6.0.5 on Apple Silicon.

// ---------------------------------------------------------------------------
// Formula (from `brew info --json=v2 --installed` -> formulae[])
// ---------------------------------------------------------------------------

export interface FormulaVersions {
  stable: string | null;
  head: string | null;
  bottle: boolean;
}

export interface RuntimeDependency {
  full_name: string;
  version: string;
  declared_directly?: boolean;
}

/** One installed keg of a formula. A formula may have several. */
export interface InstalledKeg {
  version: string;
  used_options: string[];
  built_as_bottle: boolean;
  poured_from_bottle: boolean;
  time: number | null; // unix epoch install time
  runtime_dependencies: RuntimeDependency[];
  installed_on_request: boolean;
}

export interface Formula {
  name: string;
  full_name: string;
  tap: string | null;
  desc: string | null;
  license: string | null;
  homepage: string;
  versions: FormulaVersions;
  revision: number;
  keg_only: boolean;
  dependencies: string[];
  build_dependencies: string[];
  optional_dependencies: string[];
  uses_from_macos: Array<string | Record<string, unknown>>;
  outdated: boolean;
  pinned: boolean;
  deprecated: boolean;
  deprecation_date?: string | null;
  deprecation_reason?: string | null;
  disabled: boolean;
  disable_date?: string | null;
  disable_reason?: string | null;
  caveats: string | null;
  service: Record<string, unknown> | null;
  /** Installed state lives HERE for formulae. */
  installed: InstalledKeg[];
}

// ---------------------------------------------------------------------------
// Cask (from `brew info --json=v2 --installed` -> casks[])
// ---------------------------------------------------------------------------

export interface Cask {
  token: string;
  full_token: string;
  tap: string | null;
  /** Display names — an ARRAY for casks (unlike formula scalar name). */
  name: string[];
  desc: string | null;
  homepage: string;
  /** Latest available version. */
  version: string;
  /** Installed version string, or null if not installed. */
  installed: string | null;
  installed_time: number | null;
  outdated: boolean;
  /** App self-updates outside brew; null = unknown. */
  auto_updates: boolean | null;
  depends_on: Record<string, unknown>;
  artifacts: unknown[];
  sha256: string;
  deprecated: boolean;
  deprecation_date?: string | null;
  deprecation_reason?: string | null;
  disabled: boolean;
  disable_date?: string | null;
  disable_reason?: string | null;
  caveats?: string | null;
}

export interface InstalledInfo {
  formulae: Formula[];
  casks: Cask[];
}

// ---------------------------------------------------------------------------
// Outdated (`brew outdated --json=v2 --greedy`)
// ---------------------------------------------------------------------------

export interface OutdatedFormula {
  name: string;
  installed_versions: string[];
  current_version: string;
  pinned: boolean;
  pinned_version: string | null;
}

export interface OutdatedCask {
  name: string;
  installed_versions: string[];
  current_version: string;
}

export interface OutdatedInfo {
  formulae: OutdatedFormula[];
  casks: OutdatedCask[];
}

// ---------------------------------------------------------------------------
// Services (`brew services list --json`)
// ---------------------------------------------------------------------------

export type ServiceStatus =
  | "none"
  | "started"
  | "stopped"
  | "error"
  | "scheduled"
  | "other"
  | "unknown";

export interface Service {
  name: string;
  status: ServiceStatus;
  user: string | null;
  file: string;
  exit_code: number | null;
}

// ---------------------------------------------------------------------------
// Taps (`brew tap`) and environment (`brew config`)
// ---------------------------------------------------------------------------

export interface Tap {
  owner: string;
  repo: string;
  name: string; // owner/repo
}

export type BrewEnvironment = Record<string, string>;

export type BrewfileItemKind = "formula" | "cask" | "tap";

export interface BrewfileItem {
  id: string;
  kind: BrewfileItemKind;
}

export interface BrewfileDiff {
  file: string;
  /** In the Brewfile but not installed. */
  missing: BrewfileItem[];
  /** Installed (intentionally) but not in the Brewfile. */
  extra: BrewfileItem[];
  inSync: boolean;
}

export interface DiskEntry {
  name: string;
  kind: "formula" | "cask";
  bytes: number;
}

export interface DiskUsage {
  totalBytes: number;
  entries: DiskEntry[];
}

export interface CleanupPreview {
  /** Human string e.g. "1.2GB". */
  freeable: string | null;
  /** Bytes if parseable. */
  freeableBytes: number | null;
  paths: string[];
}

// ---------------------------------------------------------------------------
// Unified Package view-model (UI-facing)
// ---------------------------------------------------------------------------

export type PackageKind = "formula" | "cask" | "global";

export interface Package {
  id: string; // formula full_name OR cask token OR package name
  /** Which package manager this belongs to. */
  provider: string;
  kind: PackageKind;
  displayName: string;
  tap: string | null;
  desc: string | null;
  homepage: string;
  installedVersion: string | null;
  latestVersion: string | null;
  outdated: boolean;
  pinned: boolean;
  deprecated: boolean;
  disabled: boolean;
  installedOnRequest: boolean;
  isDependencyOnly: boolean;
  installTime: number | null;
  caveats: string | null;
  autoUpdates?: boolean | null;
}

// ---------------------------------------------------------------------------
// Catalog (formulae.brew.sh) entries for Discover/search
// ---------------------------------------------------------------------------

export interface CatalogEntry {
  id: string;
  provider: string;
  kind: PackageKind;
  displayName: string;
  desc: string | null;
  homepage: string | null;
  version: string | null;
  tap: string | null;
  installed: boolean;
}

// ---------------------------------------------------------------------------
// Dependency graph
// ---------------------------------------------------------------------------

export interface DepNode {
  id: string;
  installed: boolean;
  outdated: boolean;
  isRoot: boolean;
}

export interface DepEdge {
  /** source depends on target. */
  source: string;
  target: string;
}

export interface DepGraph {
  root: string;
  nodes: DepNode[];
  edges: DepEdge[];
}

// ---------------------------------------------------------------------------
// System / diagnostics
// ---------------------------------------------------------------------------

export interface SystemInfo {
  brewFound: boolean;
  brewPath: string | null;
  prefix: string | null;
  arch: "arm64" | "x86_64" | "unknown";
  allPrefixes: string[];
  config: BrewEnvironment;
  cacheRoot: string | null;
  counts: { formulae: number; casks: number; taps: number; outdated: number };
}

// ---------------------------------------------------------------------------
// AI assistant
// ---------------------------------------------------------------------------

export type AiProtocol = "anthropic" | "openai";

/** Config as exposed to the UI — the API key is never sent to the client. */
export interface AiConfigPublic {
  configured: boolean;
  protocol: AiProtocol;
  baseURL: string;
  model: string;
}

export type AiAnalysisKind = "disk" | "security" | "deps" | "alternatives" | "version" | "freeform";

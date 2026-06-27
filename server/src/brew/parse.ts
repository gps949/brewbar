import type {
  Cask,
  CleanupPreview,
  Formula,
  InstalledInfo,
  OutdatedInfo,
  Package,
  Service,
  ServiceStatus,
  Tap,
} from "@brewbar/shared";

// --------------------------------------------------------------------------
// JSON parsers
// --------------------------------------------------------------------------

export function parseInfo(json: string): InstalledInfo {
  const raw = JSON.parse(json) as { formulae?: Formula[]; casks?: Cask[] };
  return {
    formulae: raw.formulae ?? [],
    casks: raw.casks ?? [],
  };
}

export function parseOutdated(json: string): OutdatedInfo {
  const raw = JSON.parse(json) as Partial<OutdatedInfo>;
  return {
    formulae: raw.formulae ?? [],
    casks: raw.casks ?? [],
  };
}

const SERVICE_STATUSES: ServiceStatus[] = [
  "none",
  "started",
  "stopped",
  "error",
  "scheduled",
  "other",
];

export function parseServices(json: string): Service[] {
  const raw = JSON.parse(json) as Array<Record<string, unknown>>;
  return raw.map((s) => {
    const status = String(s.status ?? "unknown") as ServiceStatus;
    return {
      name: String(s.name ?? ""),
      status: SERVICE_STATUSES.includes(status) ? status : "unknown",
      user: (s.user as string | null) ?? null,
      file: String(s.file ?? ""),
      exit_code: (s.exit_code as number | null) ?? null,
    };
  });
}

// --------------------------------------------------------------------------
// Line / text parsers
// --------------------------------------------------------------------------

function nonEmptyLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

export function parseLeaves(text: string): string[] {
  return nonEmptyLines(text);
}

export function parseTaps(text: string): Tap[] {
  return nonEmptyLines(text).map((name) => {
    const slash = name.indexOf("/");
    return {
      owner: slash === -1 ? name : name.slice(0, slash),
      repo: slash === -1 ? "" : name.slice(slash + 1),
      name,
    };
  });
}

export function parseConfig(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of nonEmptyLines(text)) {
    const idx = line.indexOf(": ");
    if (idx === -1) continue;
    out[line.slice(0, idx)] = line.slice(idx + 2);
  }
  return out;
}

const SIZE_UNITS: Record<string, number> = {
  B: 1,
  KB: 1024,
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  TB: 1024 ** 4,
};

export function parseSize(s: string): number | null {
  const m = s.trim().match(/^([\d.]+)\s*([KMGT]?B)$/i);
  if (!m) return null;
  const value = parseFloat(m[1]!);
  const unit = m[2]!.toUpperCase();
  const mult = SIZE_UNITS[unit];
  if (mult === undefined || Number.isNaN(value)) return null;
  return Math.round(value * mult);
}

export function parseCleanupDryRun(text: string): CleanupPreview {
  const paths: string[] = [];
  let freeable: string | null = null;
  for (const line of text.split("\n")) {
    const rm = line.match(/^Would remove:\s+(.+?)(?:\s+\([^)]*\))?\s*$/);
    if (rm) paths.push(rm[1]!);
    const free = line.match(/would free approximately\s+([\d.]+\s*[KMGT]?B)/i);
    if (free) freeable = free[1]!.replace(/\s+/g, "");
  }
  return {
    freeable,
    freeableBytes: freeable ? parseSize(freeable) : null,
    paths,
  };
}

// --------------------------------------------------------------------------
// Unified Package view-model
// --------------------------------------------------------------------------

export function toPackages(info: InstalledInfo, leaves: string[], outdatedNames?: Set<string>): Package[] {
  const leafSet = new Set(leaves);
  const packages: Package[] = [];

  for (const f of info.formulae) {
    const keg = f.installed[0];
    const installedOnRequest = keg?.installed_on_request ?? false;
    const installed = f.installed.length > 0;
    packages.push({
      id: f.full_name,
      provider: "brew",
      kind: "formula",
      displayName: f.name,
      tap: f.tap,
      desc: f.desc,
      homepage: f.homepage,
      installedVersion: keg?.version ?? null,
      latestVersion: f.versions.stable,
      outdated: f.outdated || (outdatedNames?.has(f.full_name) ?? false),
      pinned: f.pinned,
      deprecated: f.deprecated,
      disabled: f.disabled,
      installedOnRequest,
      isDependencyOnly: installed && !installedOnRequest && !leafSet.has(f.full_name),
      installTime: keg?.time ?? null,
      caveats: f.caveats,
    });
  }

  for (const c of info.casks) {
    packages.push({
      id: c.token,
      provider: "brew",
      kind: "cask",
      displayName: c.name[0] ?? c.token,
      tap: c.tap,
      desc: c.desc,
      homepage: c.homepage,
      installedVersion: c.installed,
      latestVersion: c.version,
      outdated: c.outdated || (outdatedNames?.has(c.token) ?? false),
      pinned: false,
      deprecated: c.deprecated,
      disabled: c.disabled,
      installedOnRequest: true, // casks are always user-intent
      isDependencyOnly: false,
      installTime: c.installed_time,
      caveats: c.caveats ?? null,
      autoUpdates: c.auto_updates,
    });
  }

  return packages;
}

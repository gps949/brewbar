import { existsSync, readFileSync } from "node:fs";
import type { Package, PackageDetail, ProviderId } from "@brewbar/shared";
import { capture } from "./exec.ts";

/** Disk size in bytes via `du -sk`. `-L` follows symlinks (pnpm/bun link into a store). */
export async function duBytes(path: string, followLinks = false): Promise<number | null> {
  if (!path || !existsSync(path)) return null;
  const { stdout, exitCode } = await capture("du", [followLinks ? "-skL" : "-sk", path], undefined, 8000);
  if (exitCode !== 0) return null;
  const kb = parseInt(stdout.trim().split(/\s+/)[0] ?? "", 10);
  return Number.isFinite(kb) ? kb * 1024 : null;
}

/** Normalize a Python project name to its dist-info dir stem (PEP 503/427). */
function pyDistName(id: string): string {
  return id.toLowerCase().replace(/[-_.]+/g, "_");
}

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
}

/** Turn a package.json repository / git URL into a browsable https URL. */
function cleanRepoUrl(repo: unknown): string | null {
  let url = typeof repo === "string" ? repo : ((repo as { url?: string } | null)?.url ?? null);
  if (!url) return null;
  url = url.replace(/^git\+/, "").replace(/^git:\/\//, "https://").replace(/\.git$/, "");
  if (url.startsWith("github:")) url = "https://github.com/" + url.slice(7);
  if (url.startsWith("git@github.com:")) url = "https://github.com/" + url.slice(15);
  return url;
}

/**
 * The configured source/registry for a provider — the cross-manager analogue
 * of a Homebrew tap. Best-effort; falls back to each ecosystem's default.
 */
export async function detectSource(providerId: ProviderId, bin: string): Promise<string | null> {
  try {
    switch (providerId) {
      case "npm":
      case "pnpm":
        return (await capture(bin, ["config", "get", "registry"])).stdout.trim() || "https://registry.npmjs.org/";
      case "bun":
        return "https://registry.npmjs.org/";
      case "pip": {
        const v = (await capture(bin, ["config", "get", "global.index-url"])).stdout.trim();
        return v && /^https?:\/\//.test(v) ? v : "https://pypi.org/simple";
      }
      case "gem": {
        const m = (await capture(bin, ["sources"])).stdout.match(/https?:\/\/\S+/);
        return m ? m[0] : "https://rubygems.org/";
      }
      case "cargo":
        return "https://crates.io";
      case "go":
        return (await capture(bin, ["env", "GOPROXY"])).stdout.trim() || null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

interface PkgJson {
  description?: string;
  homepage?: string;
  version?: string;
  repository?: unknown;
}

/** npm / pnpm / bun all store a real package.json per global package. */
async function enrichNode(d: PackageDetail, providerId: ProviderId, bin: string): Promise<void> {
  const root =
    providerId === "bun"
      ? `${process.env.HOME}/node_modules`
      : (await capture(bin, ["root", "-g"])).stdout.trim() || null;
  if (!root) return;
  const dir = `${root}/${d.id}`;
  const pj = readJson<PkgJson>(`${dir}/package.json`);
  if (pj) {
    d.description = pj.description ?? d.description;
    d.homepage = pj.homepage ?? d.homepage;
    d.repository = cleanRepoUrl(pj.repository);
    if (!d.installedVersion) d.installedVersion = pj.version ?? null;
  }
  d.sizeBytes = await duBytes(dir, true);
}

async function enrichPip(d: PackageDetail, bin: string): Promise<void> {
  const { stdout } = await capture(bin, ["show", d.id]);
  const f: Record<string, string> = {};
  for (const line of stdout.split("\n")) {
    const m = line.match(/^([\w-]+):\s*(.*)$/);
    if (m) f[m[1]!.toLowerCase()] = m[2]!.trim();
  }
  d.description = f["summary"] || d.description;
  d.homepage = f["home-page"] || d.homepage;
  if (!d.installedVersion) d.installedVersion = f["version"] || null;

  const loc = f["location"];
  if (!loc) return;
  const distInfo = `${loc}/${pyDistName(d.id)}-${d.installedVersion}.dist-info`;
  // Modern packages often leave Home-page empty — fall back to METADATA Project-URL.
  if (!d.homepage && existsSync(`${distInfo}/METADATA`)) {
    const meta = readFileSync(`${distInfo}/METADATA`, "utf8");
    const m = meta.match(/^Project-URL:\s*(?:Homepage|Repository|Source)[^,]*,\s*(\S+)/im);
    if (m) d.homepage = m[1]!;
  }
  let bytes = (await duBytes(distInfo)) ?? 0;
  if (existsSync(`${distInfo}/top_level.txt`)) {
    for (const t of readFileSync(`${distInfo}/top_level.txt`, "utf8").split("\n").map((s) => s.trim()).filter(Boolean)) {
      bytes += (await duBytes(`${loc}/${t}`)) ?? 0;
    }
  }
  d.sizeBytes = bytes || null;
}

async function enrichGem(d: PackageDetail, bin: string): Promise<void> {
  const { stdout } = await capture(bin, ["info", "-l", d.id]);
  const lines = stdout.split("\n");
  const home = stdout.match(/^\s*Homepage:\s*(.+)$/m);
  if (home) d.homepage = home[1]!.trim();
  if (!d.installedVersion) {
    const ver = stdout.match(/\(([^)]+)\)/);
    if (ver) d.installedVersion = ver[1]!.split(",")[0]!.trim();
  }
  // The description is the indented prose paragraph trailing the metadata lines.
  // "Installed at" may be suffixed "(default)" for gems bundled with Ruby.
  const idx = lines.findIndex((l) => /^\s*Installed at(\s*\(default\))?:/.test(l));
  if (idx >= 0) {
    const desc = lines.slice(idx + 1).map((l) => l.trim()).filter(Boolean).join(" ");
    if (desc) d.description = desc;
  }
  const gemdir = (await capture(bin, ["environment", "gemdir"])).stdout.trim();
  if (gemdir && d.installedVersion) d.sizeBytes = await duBytes(`${gemdir}/gems/${d.id}-${d.installedVersion}`);
}

async function enrichCargo(d: PackageDetail, bin: string): Promise<void> {
  // No manifest survives `cargo install`; report version + binary footprint offline.
  const { stdout } = await capture(bin, ["install", "--list"]);
  const bins: string[] = [];
  let found = false;
  for (const line of stdout.split("\n")) {
    const head = line.match(/^(\S+)\s+v(\S+):\s*$/);
    if (head) {
      found = head[1] === d.id;
      if (found && !d.installedVersion) d.installedVersion = head[2]!;
      continue;
    }
    if (found && /^\s+\S/.test(line)) bins.push(line.trim());
  }
  const binDir = `${process.env.HOME}/.cargo/bin`;
  let bytes = 0;
  for (const b of bins) bytes += (await duBytes(`${binDir}/${b}`)) ?? 0;
  d.sizeBytes = bytes || null;
}

async function enrichGo(d: PackageDetail, bin: string, base: Package): Promise<void> {
  // Go modules have no description; the module path is the repository.
  d.description = null;
  d.repository = "https://" + d.id.replace(/\/v\d+$/, "");
  // base.desc carries the installed binary name (see go provider listPackages).
  const binName = base.desc;
  if (!binName) return;
  const gobin = (await capture(bin, ["env", "GOBIN"])).stdout.trim();
  const gopath = (await capture(bin, ["env", "GOPATH"])).stdout.trim();
  const dir = gobin || (gopath ? `${gopath}/bin` : null);
  if (dir) d.sizeBytes = await duBytes(`${dir}/${binName}`);
}

/**
 * Stream per-package disk sizes for a non-brew provider. Shared roots are
 * resolved ONCE, then each package dir is `du`-ed — no per-package CLI call, so
 * scanning hundreds of packages stays fast enough for live progress. `emit` is
 * awaited per package so the caller (SSE route) can flush progress.
 */
export async function scanProviderSizes(
  providerId: ProviderId,
  bin: string,
  packages: Package[],
  emit: (id: string, bytes: number | null) => Promise<void>,
  signal?: AbortSignal,
  concurrency = 8,
): Promise<void> {
  let sizer: (p: Package) => Promise<number | null> = async () => null;
  switch (providerId) {
    case "npm":
    case "pnpm":
    case "bun": {
      const root =
        providerId === "bun" ? `${process.env.HOME}/node_modules` : (await capture(bin, ["root", "-g"])).stdout.trim();
      if (root) sizer = (p) => duBytes(`${root}/${p.id}`, true);
      break;
    }
    case "pip": {
      // Resolve site-packages once; don't let a single bad first package zero the scan.
      let loc = "";
      for (const probe of packages.slice(0, 5)) {
        const m = (await capture(bin, ["show", probe.id])).stdout.match(/^Location:\s*(.*)$/m);
        if (m) {
          loc = m[1]!.trim();
          break;
        }
      }
      if (loc)
        sizer = async (p) => {
          if (!p.installedVersion) return null;
          const distInfo = `${loc}/${pyDistName(p.id)}-${p.installedVersion}.dist-info`;
          let bytes = (await duBytes(distInfo)) ?? 0;
          if (existsSync(`${distInfo}/top_level.txt`)) {
            for (const t of readFileSync(`${distInfo}/top_level.txt`, "utf8").split("\n").map((s) => s.trim()).filter(Boolean)) {
              bytes += (await duBytes(`${loc}/${t}`)) ?? 0;
            }
          }
          return bytes || null;
        };
      break;
    }
    case "gem": {
      const gemdir = (await capture(bin, ["environment", "gemdir"])).stdout.trim();
      if (gemdir) sizer = (p) => (p.installedVersion ? duBytes(`${gemdir}/gems/${p.id}-${p.installedVersion}`) : Promise.resolve(null));
      break;
    }
    case "cargo": {
      const map = new Map<string, string[]>();
      let cur: string | null = null;
      for (const line of (await capture(bin, ["install", "--list"])).stdout.split("\n")) {
        const head = line.match(/^(\S+)\s+v\S+:\s*$/);
        if (head) {
          cur = head[1]!;
          map.set(cur, []);
          continue;
        }
        if (cur && /^\s+\S/.test(line)) map.get(cur)!.push(line.trim());
      }
      const binDir = `${process.env.HOME}/.cargo/bin`;
      sizer = async (p) => {
        let b = 0;
        for (const x of map.get(p.id) ?? []) b += (await duBytes(`${binDir}/${x}`)) ?? 0;
        return b || null;
      };
      break;
    }
    case "go": {
      const gobin = (await capture(bin, ["env", "GOBIN"])).stdout.trim();
      const gopath = (await capture(bin, ["env", "GOPATH"])).stdout.trim();
      const dir = gobin || (gopath ? `${gopath}/bin` : null);
      if (dir) sizer = (p) => (p.desc ? duBytes(`${dir}/${p.desc}`) : Promise.resolve(null));
      break;
    }
  }
  let next = 0;
  async function worker(): Promise<void> {
    for (;;) {
      if (signal?.aborted) return;
      const i = next++;
      if (i >= packages.length) return;
      const p = packages[i]!;
      let bytes: number | null = null;
      try {
        bytes = await sizer(p);
      } catch {
        /* skip unreadable package */
      }
      if (signal?.aborted) return;
      await emit(p.id, bytes);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, packages.length || 1) }, worker));
}

/**
 * Build rich detail for one non-brew package. `base` is the already-listed
 * Package (authoritative for id/version); this fills description/homepage/
 * repository/size from the fastest offline source per ecosystem.
 */
export async function packageDetail(
  providerId: ProviderId,
  bin: string,
  base: Package,
  source: string | null,
): Promise<PackageDetail> {
  const d: PackageDetail = {
    id: base.id,
    provider: providerId,
    displayName: base.displayName,
    description: base.desc,
    homepage: base.homepage || null,
    repository: null,
    installedVersion: base.installedVersion,
    latestVersion: base.latestVersion,
    sizeBytes: null,
    source,
  };
  try {
    switch (providerId) {
      case "npm":
      case "pnpm":
      case "bun":
        await enrichNode(d, providerId, bin);
        break;
      case "pip":
        await enrichPip(d, bin);
        break;
      case "gem":
        await enrichGem(d, bin);
        break;
      case "cargo":
        await enrichCargo(d, bin);
        break;
      case "go":
        await enrichGo(d, bin, base);
        break;
    }
  } catch {
    /* best-effort: return whatever we have */
  }
  return d;
}

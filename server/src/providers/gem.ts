import type { CatalogEntry, GenericAction, Package } from "@brewbar/shared";
import { capture } from "./exec.ts";
import { catalogEntry, pkg, type OutdatedRow, type Provider, type ProviderBuild } from "./types.ts";

/** Parse `gem list --local`: "name (1.2.3, 1.0.0)" or "name (default: 1.0)". */
export function parseGemList(text: string): Package[] {
  const out: Package[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^(\S+)\s+\(([^)]+)\)\s*$/);
    if (!m) continue;
    const version = m[2]!.replace(/default:\s*/g, "").split(",")[0]!.trim();
    out.push(pkg("gem", m[1]!, version, null));
  }
  return out;
}

/** Parse `gem outdated`: "name (current < latest)". */
export function parseGemOutdated(text: string): OutdatedRow[] {
  const out: OutdatedRow[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^(\S+)\s+\((\S+)\s+<\s+([^)]+)\)\s*$/);
    if (m) out.push({ id: m[1]!, name: m[1]!, installed: m[2]!, latest: m[3]!.trim() });
  }
  return out;
}

export function parseGemSearch(text: string): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^(\S+)\s+\(([^)]+)\)\s*$/);
    if (m) out.push(catalogEntry("gem", m[1]!, m[2]!.split(",")[0]!.trim(), null));
  }
  return out;
}

export const gemProvider: Provider = {
  id: "gem",
  label: "gem (Ruby)",
  cmd: "gem",
  scope: "Ruby gems (installed with --user-install)",
  actions: ["install", "uninstall", "upgrade", "upgrade-all"],
  canOutdated: true,
  canSearch: true,
  osvEcosystem: "RubyGems",

  async detect() {
    const bin = Bun.which("gem");
    if (!bin) return { available: false, bin: null, version: null };
    const { stdout, exitCode } = await capture(bin, ["--version"]);
    return { available: exitCode === 0, bin, version: stdout.trim() || null };
  },

  async listPackages(bin) {
    const { stdout } = await capture(bin, ["list", "--local"]);
    return parseGemList(stdout);
  },

  async listOutdated(bin) {
    const { stdout } = await capture(bin, ["outdated"]);
    return parseGemOutdated(stdout);
  },

  async search(bin, q) {
    const { stdout } = await capture(bin, ["search", `^${q}`]);
    return parseGemSearch(stdout).slice(0, 40);
  },

  build(action: GenericAction, ids: string[]): ProviderBuild {
    switch (action) {
      case "install":
        // --user-install avoids needing sudo for the system Ruby.
        return { argv: ["install", "--user-install", ...ids], needsPty: false, destructive: false, dryRunnable: false };
      case "uninstall":
        return { argv: ["uninstall", "-x", ...ids], needsPty: false, destructive: true, dryRunnable: false };
      case "upgrade":
        return { argv: ["update", "--user-install", ...ids], needsPty: false, destructive: false, dryRunnable: false };
      case "upgrade-all":
        return { argv: ["update", "--user-install"], needsPty: false, destructive: false, dryRunnable: false };
    }
  },
};

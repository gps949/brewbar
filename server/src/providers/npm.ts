import type { CatalogEntry, GenericAction, Package } from "@brewbar/shared";
import { capture, safeJson } from "./exec.ts";
import { catalogEntry, pkg, type OutdatedRow, type Provider, type ProviderBuild } from "./types.ts";

interface NpmList {
  dependencies?: Record<string, { version?: string }>;
}
type NpmOutdated = Record<string, { current?: string; latest?: string; wanted?: string }>;
interface NpmSearchItem {
  name: string;
  version?: string;
  description?: string;
}

export function parseNpmList(json: string): Package[] {
  const data = safeJson<NpmList>(json, {});
  return Object.entries(data.dependencies ?? {})
    .filter(([name]) => name !== "npm")
    .map(([name, info]) => pkg("npm", name, info.version ?? null, null));
}

export function parseNpmOutdated(json: string): OutdatedRow[] {
  const data = safeJson<NpmOutdated>(json, {});
  return Object.entries(data)
    .filter(([, v]) => v.current && v.latest && v.current !== v.latest)
    .map(([name, v]) => ({ id: name, name, installed: v.current!, latest: v.latest! }));
}

export function parseNpmSearch(json: string): CatalogEntry[] {
  const data = safeJson<NpmSearchItem[]>(json, []);
  return data.map((i) => catalogEntry("npm", i.name, i.version ?? null, i.description ?? null));
}

export const npmProvider: Provider = {
  id: "npm",
  label: "npm (global)",
  cmd: "npm",
  scope: "Global npm packages (npm -g)",
  actions: ["install", "uninstall", "upgrade", "upgrade-all"],
  canOutdated: true,
  canSearch: true,
  osvEcosystem: "npm",

  async detect() {
    const bin = Bun.which("npm");
    if (!bin) return { available: false, bin: null, version: null };
    const { stdout, exitCode } = await capture(bin, ["--version"]);
    return { available: exitCode === 0, bin, version: stdout.trim() || null };
  },

  async listPackages(bin) {
    const { stdout } = await capture(bin, ["ls", "-g", "--depth=0", "--json"]);
    return parseNpmList(stdout);
  },

  async listOutdated(bin) {
    // npm outdated exits 1 when anything is outdated — we ignore the code.
    const { stdout } = await capture(bin, ["outdated", "-g", "--json"]);
    return parseNpmOutdated(stdout);
  },

  async search(bin, q) {
    const { stdout } = await capture(bin, ["search", "--json", q]);
    return parseNpmSearch(stdout).slice(0, 40);
  },

  build(action: GenericAction, ids: string[]): ProviderBuild {
    switch (action) {
      case "install":
        return { argv: ["install", "-g", ...ids], needsPty: false, destructive: false, dryRunnable: false };
      case "uninstall":
        return { argv: ["uninstall", "-g", ...ids], needsPty: false, destructive: true, dryRunnable: false };
      case "upgrade":
        return { argv: ["install", "-g", ...ids.map((i) => `${i}@latest`)], needsPty: false, destructive: false, dryRunnable: false };
      case "upgrade-all":
        return { argv: ["update", "-g"], needsPty: false, destructive: false, dryRunnable: false };
    }
  },
};

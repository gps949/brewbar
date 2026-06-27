import type { GenericAction, Package } from "@brewbar/shared";
import { capture, safeJson } from "./exec.ts";
import { pkg, type Provider, type ProviderBuild } from "./types.ts";

interface PnpmListEntry {
  dependencies?: Record<string, { version?: string }>;
}

/** Parse `pnpm ls -g --json` (an array, each with optional dependencies). */
export function parsePnpmList(json: string): Package[] {
  const arr = safeJson<PnpmListEntry[]>(json, []);
  const out: Package[] = [];
  for (const entry of arr) {
    for (const [name, info] of Object.entries(entry.dependencies ?? {})) {
      out.push(pkg("pnpm", name, info.version ?? null, null));
    }
  }
  return out;
}

export const pnpmProvider: Provider = {
  id: "pnpm",
  label: "pnpm (global)",
  cmd: "pnpm",
  scope: "Global pnpm packages (pnpm add -g)",
  actions: ["install", "uninstall", "upgrade", "upgrade-all"],
  canOutdated: false,
  canSearch: false,
  osvEcosystem: "npm",

  async detect() {
    const bin = Bun.which("pnpm");
    if (!bin) return { available: false, bin: null, version: null };
    const { stdout, exitCode } = await capture(bin, ["--version"]);
    return { available: exitCode === 0, bin, version: stdout.trim() || null };
  },

  async listPackages(bin) {
    const { stdout } = await capture(bin, ["ls", "-g", "--json"]);
    return parsePnpmList(stdout);
  },

  async listOutdated() {
    return [];
  },
  async search() {
    return [];
  },

  build(action: GenericAction, ids: string[]): ProviderBuild {
    switch (action) {
      case "uninstall":
        return { argv: ["remove", "-g", ...ids], needsPty: false, destructive: true, dryRunnable: false };
      case "install":
        return { argv: ["add", "-g", ...ids], needsPty: false, destructive: false, dryRunnable: false };
      case "upgrade":
        return { argv: ["add", "-g", ...ids.map((i) => (i.includes("@") ? i : `${i}@latest`))], needsPty: false, destructive: false, dryRunnable: false };
      case "upgrade-all":
        return { argv: ["update", "-g"], needsPty: false, destructive: false, dryRunnable: false };
    }
  },
};

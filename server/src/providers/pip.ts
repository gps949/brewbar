import type { GenericAction, Package } from "@brewbar/shared";
import { capture, safeJson } from "./exec.ts";
import { pkg, type OutdatedRow, type Provider, type ProviderBuild } from "./types.ts";

interface PipPkg {
  name: string;
  version: string;
}
interface PipOutdated {
  name: string;
  version: string;
  latest_version: string;
}

export function parsePipList(json: string): Package[] {
  return safeJson<PipPkg[]>(json, []).map((p) => pkg("pip", p.name, p.version, null));
}

export function parsePipOutdated(json: string): OutdatedRow[] {
  return safeJson<PipOutdated[]>(json, []).map((p) => ({
    id: p.name,
    name: p.name,
    installed: p.version,
    latest: p.latest_version,
  }));
}

export const pipProvider: Provider = {
  id: "pip",
  label: "pip (Python)",
  cmd: "pip3",
  scope: "Python packages in the active environment (pip3)",
  actions: ["install", "uninstall", "upgrade"],
  canOutdated: true,
  canSearch: false, // PyPI disabled `pip search`
  osvEcosystem: "PyPI",

  async detect() {
    const bin = Bun.which("pip3") ?? Bun.which("pip");
    if (!bin) return { available: false, bin: null, version: null };
    const { stdout, exitCode } = await capture(bin, ["--version"]);
    return { available: exitCode === 0, bin, version: stdout.split(" ")[1] ?? null };
  },

  async listPackages(bin) {
    const { stdout } = await capture(bin, ["list", "--format=json"]);
    return parsePipList(stdout);
  },

  async listOutdated(bin) {
    const { stdout } = await capture(bin, ["list", "--outdated", "--format=json"]);
    return parsePipOutdated(stdout);
  },

  async search() {
    return [];
  },

  build(action: GenericAction, ids: string[]): ProviderBuild {
    switch (action) {
      case "install":
        return { argv: ["install", ...ids], needsPty: false, destructive: false, dryRunnable: false };
      case "uninstall":
        return { argv: ["uninstall", "-y", ...ids], needsPty: false, destructive: true, dryRunnable: false };
      case "upgrade":
        return { argv: ["install", "--upgrade", ...ids], needsPty: false, destructive: false, dryRunnable: false };
      case "upgrade-all":
        return { argv: ["install", "--upgrade", ...ids], needsPty: false, destructive: false, dryRunnable: false };
    }
  },
};

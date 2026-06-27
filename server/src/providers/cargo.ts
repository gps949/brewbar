import type { CatalogEntry, GenericAction, Package } from "@brewbar/shared";
import { capture } from "./exec.ts";
import { catalogEntry, pkg, type Provider, type ProviderBuild } from "./types.ts";

/** Parse `cargo install --list`: "name vX.Y.Z:" then indented binaries. */
export function parseCargoList(text: string): Package[] {
  const out: Package[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^(\S+)\s+v(\S+):\s*$/);
    if (m) out.push(pkg("cargo", m[1]!, m[2]!, null));
  }
  return out;
}

/** Parse `cargo search`: `name = "version"    # description`. */
export function parseCargoSearch(text: string): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^(\S+)\s*=\s*"([^"]+)"\s*(?:#\s*(.*))?$/);
    if (m) out.push(catalogEntry("cargo", m[1]!, m[2]!, m[3]?.trim() ?? null));
  }
  return out;
}

export const cargoProvider: Provider = {
  id: "cargo",
  label: "cargo (Rust)",
  cmd: "cargo",
  scope: "Globally installed crates (cargo install)",
  actions: ["install", "uninstall", "upgrade"],
  canOutdated: false,
  canSearch: true,
  osvEcosystem: "crates.io",

  async detect() {
    const bin = Bun.which("cargo");
    if (!bin) return { available: false, bin: null, version: null };
    const { stdout, exitCode } = await capture(bin, ["--version"]);
    return { available: exitCode === 0, bin, version: stdout.split(" ")[1] ?? null };
  },

  async listPackages(bin) {
    const { stdout } = await capture(bin, ["install", "--list"]);
    return parseCargoList(stdout);
  },

  async listOutdated() {
    return [];
  },

  async search(bin, q) {
    const { stdout } = await capture(bin, ["search", q, "--limit", "30"]);
    return parseCargoSearch(stdout);
  },

  build(action: GenericAction, ids: string[]): ProviderBuild {
    switch (action) {
      case "install":
      case "upgrade":
      case "upgrade-all":
        return { argv: ["install", ...ids], needsPty: false, destructive: false, dryRunnable: false };
      case "uninstall":
        return { argv: ["uninstall", ...ids], needsPty: false, destructive: true, dryRunnable: false };
    }
  },
};

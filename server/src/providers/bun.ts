import type { GenericAction, Package } from "@brewbar/shared";
import { capture } from "./exec.ts";
import { pkg, type Provider, type ProviderBuild } from "./types.ts";

/** Parse `bun pm ls -g` tree output: "├── name@version". */
export function parseBunList(text: string): Package[] {
  const out: Package[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^[├└]──\s+(@?[\w.-]+(?:\/[\w.-]+)?)@([\w.\-+]+)\s*$/);
    if (m) out.push(pkg("bun", m[1]!, m[2]!, null));
  }
  return out;
}

export const bunProvider: Provider = {
  id: "bun",
  label: "bun (global)",
  cmd: "bun",
  scope: "Global bun packages (bun add -g)",
  actions: ["install", "uninstall", "upgrade"],
  canOutdated: false,
  canSearch: false,
  osvEcosystem: "npm", // bun installs npm packages

  async detect() {
    const bin = Bun.which("bun");
    if (!bin) return { available: false, bin: null, version: null };
    const { stdout, exitCode } = await capture(bin, ["--version"]);
    return { available: exitCode === 0, bin, version: stdout.trim() || null };
  },

  async listPackages(bin) {
    const { stdout } = await capture(bin, ["pm", "ls", "-g"]);
    return parseBunList(stdout);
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
      case "upgrade":
      case "upgrade-all":
        return { argv: ["add", "-g", ...ids.map((i) => (i.includes("@") ? i : `${i}@latest`))], needsPty: false, destructive: false, dryRunnable: false };
    }
  },
};

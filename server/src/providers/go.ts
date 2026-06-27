import { existsSync, readdirSync, statSync } from "node:fs";
import type { GenericAction, Package } from "@brewbar/shared";
import { capture } from "./exec.ts";
import { pkg, type Provider, type ProviderBuild } from "./types.ts";

/** Parse `go version -m <bin>` output → {module, version} from the `mod` line. */
export function parseGoVersionMod(output: string): { module: string; version: string } | null {
  for (const line of output.split("\n")) {
    const m = line.trim().match(/^mod\s+(\S+)\s+(\S+)/);
    if (m) return { module: m[1]!, version: m[2]! };
  }
  return null;
}

async function goBinDir(bin: string): Promise<string | null> {
  const gobin = (await capture(bin, ["env", "GOBIN"])).stdout.trim();
  if (gobin) return gobin;
  const gopath = (await capture(bin, ["env", "GOPATH"])).stdout.trim();
  return gopath ? `${gopath}/bin` : null;
}

export const goProvider: Provider = {
  id: "go",
  label: "go (tools)",
  cmd: "go",
  scope: "Global Go tools (go install …@latest)",
  actions: ["install", "upgrade"],
  canOutdated: false,
  canSearch: false,
  osvEcosystem: "Go",

  async detect() {
    const bin = Bun.which("go");
    if (!bin) return { available: false, bin: null, version: null };
    const { stdout, exitCode } = await capture(bin, ["version"]);
    // "go version go1.23.1 darwin/arm64"
    const version = stdout.split(" ")[2]?.replace(/^go/, "") ?? null;
    return { available: exitCode === 0, bin, version };
  },

  async listPackages(bin) {
    const dir = await goBinDir(bin);
    if (!dir || !existsSync(dir)) return [];
    const out: Package[] = [];
    for (const name of readdirSync(dir)) {
      const full = `${dir}/${name}`;
      try {
        if (!statSync(full).isFile()) continue;
      } catch {
        continue;
      }
      const { stdout } = await capture(bin, ["version", "-m", full]);
      const mod = parseGoVersionMod(stdout);
      if (mod) out.push(pkg("go", mod.module, mod.version, null, name));
    }
    return out;
  },

  async listOutdated() {
    return [];
  },

  async search() {
    return [];
  },

  build(action: GenericAction, ids: string[]): ProviderBuild {
    // go install module@latest (works for both new installs and upgrades)
    const argv = ["install", ...ids.map((i) => (i.includes("@") ? i : `${i}@latest`))];
    void action;
    return { argv, needsPty: false, destructive: false, dryRunnable: false };
  },
};

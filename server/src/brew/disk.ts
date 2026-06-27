import { existsSync } from "node:fs";
import type { DiskEntry, DiskUsage } from "@brewbar/shared";
import { capture } from "../providers/exec.ts";

/** Parse `du -k -d 1 <dir>`: each line is "<kb>\t<path>". Excludes <dir> itself. */
export function parseDu(text: string, dir: string, kind: "formula" | "cask"): DiskEntry[] {
  const out: DiskEntry[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^(\d+)\t(.+)$/);
    if (!m) continue;
    const path = m[2]!;
    if (path === dir || path === `${dir}/`) continue;
    const name = path.slice(path.lastIndexOf("/") + 1);
    if (!name || name.startsWith(".")) continue;
    out.push({ name, kind, bytes: parseInt(m[1]!, 10) * 1024 });
  }
  return out;
}

/** Compute per-package disk usage by du-ing the Cellar and Caskroom. */
export async function diskUsage(prefix: string): Promise<DiskUsage> {
  const dirs: Array<[string, "formula" | "cask"]> = [
    [`${prefix}/Cellar`, "formula"],
    [`${prefix}/Caskroom`, "cask"],
  ];
  const entries: DiskEntry[] = [];
  for (const [dir, kind] of dirs) {
    if (!existsSync(dir)) continue;
    const { stdout } = await capture("du", ["-k", "-d", "1", dir]);
    entries.push(...parseDu(stdout, dir, kind));
  }
  entries.sort((a, b) => b.bytes - a.bytes);
  const totalBytes = entries.reduce((s, e) => s + e.bytes, 0);
  return { totalBytes, entries };
}

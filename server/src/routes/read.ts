import { Hono } from "hono";
import type { AppContext } from "../context.ts";
import type { BrewfileDiff, DepGraph, DepNode, DiskUsage, InstalledInfo, Package, SystemInfo } from "@brewbar/shared";
import { diskUsage } from "../brew/disk.ts";
import { parseBrewfile, diffBrewfile } from "../brewfile/service.ts";

const NO_BREW = { error: "brew-not-found" } as const;

/** All read-only GET endpoints. */
export function readRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  const packages = () => ctx.cache.get<Package[]>("installed", () => ctx.queries!.getPackages());

  r.get("/packages", async (c) => {
    if (!ctx.queries) return c.json(NO_BREW, 503);
    return c.json(await packages());
  });

  r.get("/packages/:id", async (c) => {
    if (!ctx.queries) return c.json(NO_BREW, 503);
    const id = c.req.param("id");
    const pkg = (await packages()).find((p) => p.id === id);
    if (!pkg) return c.json({ error: "not-found" }, 404);
    let usedBy: string[] = [];
    let depsTree = "";
    if (pkg.kind === "formula") {
      [usedBy, depsTree] = await Promise.all([ctx.queries.getUses(id), ctx.queries.getDepsTree(id)]);
    }
    // Disk size from the same per-package du the Maintenance view uses (cached).
    // The Cellar/Caskroom leaf dir name matches the formula short name / cask token.
    let sizeBytes: number | null = null;
    if (ctx.location) {
      const disk = await ctx.cache
        .get<DiskUsage>("disk", () => diskUsage(ctx.location!.prefix), 5 * 60_000)
        .catch(() => null);
      sizeBytes = disk?.entries.find((e) => e.name === pkg.id || e.name === pkg.displayName)?.bytes ?? null;
    }
    return c.json({ ...pkg, usedBy, depsTree, sizeBytes });
  });

  // 1-hop dependency neighborhood: the package, its direct dependencies, and
  // the installed packages that depend on it (reverse). brew formulae only.
  r.get("/packages/:id/graph", async (c) => {
    if (!ctx.queries) return c.json(NO_BREW, 503);
    const id = c.req.param("id");
    const info = await ctx.cache.get<InstalledInfo>("installed-info", () => ctx.queries!.getInstalled());
    const f = info.formulae.find((x) => x.full_name === id || x.name === id);
    if (!f) return c.json({ error: "not-found" }, 404);

    const installedNames = new Set([
      ...info.formulae.map((x) => x.full_name),
      ...info.formulae.map((x) => x.name),
    ]);
    const outdatedNames = new Set(info.formulae.filter((x) => x.outdated).map((x) => x.full_name));
    const dependents = await ctx.queries.getUses(id);

    const node = (name: string, isRoot = false): DepNode => ({
      id: name,
      installed: installedNames.has(name),
      outdated: outdatedNames.has(name),
      isRoot,
    });

    const ids = new Set<string>([id, ...f.dependencies, ...dependents]);
    const nodes = [...ids].map((n) => node(n, n === id));
    const edges = [
      ...f.dependencies.map((d) => ({ source: id, target: d })),
      ...dependents.map((u) => ({ source: u, target: id })),
    ];
    const graph: DepGraph = { root: id, nodes, edges };
    return c.json(graph);
  });

  r.get("/updates", async (c) => {
    if (!ctx.queries) return c.json(NO_BREW, 503);
    return c.json(await ctx.cache.get("outdated", () => ctx.queries!.getOutdated()));
  });

  r.get("/services", async (c) => {
    if (!ctx.queries) return c.json(NO_BREW, 503);
    return c.json(await ctx.cache.get("services", () => ctx.queries!.getServices()));
  });

  r.get("/taps", async (c) => {
    if (!ctx.queries) return c.json(NO_BREW, 503);
    return c.json(await ctx.cache.get("taps", () => ctx.queries!.getTaps()));
  });

  r.get("/discover", async (c) => {
    if (!ctx.queries) return c.json(NO_BREW, 503);
    const q = c.req.query("q") ?? "";
    if (!q.trim()) return c.json([]);
    const installedIds = new Set((await packages()).map((p) => p.id));
    try {
      return c.json(await ctx.catalog.search(q, installedIds));
    } catch {
      return c.json({ error: "catalog-unavailable" }, 502);
    }
  });

  r.get("/maintenance/cleanup-preview", async (c) => {
    if (!ctx.queries) return c.json(NO_BREW, 503);
    return c.json(await ctx.queries.getCleanupPreview());
  });

  r.get("/brewfile/diff", async (c) => {
    if (!ctx.queries) return c.json(NO_BREW, 503);
    // The path is chosen by the local user (same trust as them running
    // `brew bundle --file=…`); the server is localhost + token gated. We still
    // cap the read size so a stray huge/binary path can't exhaust memory.
    const file = c.req.query("file") || "Brewfile";
    let text: string;
    try {
      const f = Bun.file(file);
      if (!(await f.exists())) return c.json({ error: "file-not-found", file }, 404);
      if (f.size > 2_000_000) return c.json({ error: "file-too-large", file }, 413);
      text = await f.text();
    } catch {
      return c.json({ error: "file-not-found", file }, 404);
    }
    const [pkgs, taps] = await Promise.all([packages(), ctx.queries.getTaps()]);
    const { missing, extra } = diffBrewfile(parseBrewfile(text), pkgs, taps);
    const diff: BrewfileDiff = { file, missing, extra, inSync: missing.length === 0 && extra.length === 0 };
    return c.json(diff);
  });

  r.get("/maintenance/disk", async (c) => {
    if (!ctx.location) return c.json(NO_BREW, 503);
    const prefix = ctx.location.prefix;
    const data = await ctx.cache.get<DiskUsage>("disk", () => diskUsage(prefix), 5 * 60_000);
    return c.json(data);
  });

  r.get("/system", async (c) => {
    const loc = ctx.location;
    if (!ctx.queries || !loc) {
      const empty: SystemInfo = {
        brewFound: false,
        brewPath: null,
        prefix: null,
        arch: "unknown",
        allPrefixes: [],
        config: {},
        cacheRoot: null,
        counts: { formulae: 0, casks: 0, taps: 0, outdated: 0 },
      };
      return c.json(empty);
    }
    const [pkgs, taps, outdated, config, cacheRoot] = await Promise.all([
      packages(),
      ctx.cache.get("taps", () => ctx.queries!.getTaps()),
      ctx.cache.get("outdated", () => ctx.queries!.getOutdated()),
      ctx.cache.get("config", () => ctx.queries!.getConfig()),
      ctx.cache.get("cache", () => ctx.queries!.getCacheRoot()),
    ]);
    const info: SystemInfo = {
      brewFound: true,
      brewPath: loc.path,
      prefix: loc.prefix,
      arch: loc.arch,
      allPrefixes: loc.all,
      config,
      cacheRoot,
      counts: {
        formulae: pkgs.filter((p) => p.kind === "formula").length,
        casks: pkgs.filter((p) => p.kind === "cask").length,
        taps: taps.length,
        outdated: outdated.formulae.length + outdated.casks.length,
      },
    };
    return c.json(info);
  });

  return r;
}

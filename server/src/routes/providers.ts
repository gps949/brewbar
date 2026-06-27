import { Hono } from "hono";
import type { AppContext } from "../context.ts";
import type { CveScan, OutdatedRow, ProviderId, ProviderMeta } from "@brewbar/shared";
import { osvScan } from "../providers/osv.ts";
import { packageDetail } from "../providers/metadata.ts";

/** A registry update-scan result is expensive — keep it well past the default 60s. */
const OUTDATED_TTL = 30 * 60_000;

/** Provider discovery + per-provider package data (non-brew managers). */
export function providerRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  r.get("/providers", (c) => {
    const brew: ProviderMeta = {
      id: "brew",
      label: "Homebrew",
      available: !!ctx.location,
      version: null,
      bin: ctx.location?.path ?? null,
      scope: "System packages & apps",
      actions: ["install", "uninstall", "upgrade", "upgrade-all"],
      canOutdated: true,
      canSearch: true,
      osvEcosystem: null,
      source: null,
    };
    return c.json([brew, ...ctx.providers.metas()]);
  });

  const resolve = (id: string) => ctx.providers.get(id as ProviderId);

  r.get("/pm/:provider/packages", async (c) => {
    const res = resolve(c.req.param("provider"));
    if (!res) return c.json({ error: "provider-unavailable" }, 503);
    const data = await ctx.cache.get(`pm:${res.provider.id}:packages`, () => res.provider.listPackages(res.bin));
    return c.json(data);
  });

  // Rich detail for one package — id via query (?id=) so scoped/path-like ids
  // (@scope/name, golang.org/x/tools/gopls) survive routing.
  r.get("/pm/:provider/package", async (c) => {
    const res = resolve(c.req.param("provider"));
    if (!res) return c.json({ error: "provider-unavailable" }, 503);
    const id = c.req.query("id");
    if (!id) return c.json({ error: "missing-id" }, 400);
    const pkgs = await ctx.cache.get(`pm:${res.provider.id}:packages`, () => res.provider.listPackages(res.bin));
    const base = pkgs.find((p) => p.id === id);
    if (!base) return c.json({ error: "not-found" }, 404);
    // Reuse an already-computed outdated result if cached, but never trigger one
    // here: `<pm> outdated` is a network scan of every package (slow). The list
    // and Updates views own that; the drawer stays offline and fast.
    let latest = base.latestVersion;
    const od = ctx.cache.peek<Array<{ id: string; latest: string }>>(`pm:${res.provider.id}:outdated`, OUTDATED_TTL);
    if (od) latest = od.find((o) => o.id === id)?.latest ?? latest;
    const source = ctx.providers.metas().find((m) => m.id === res.provider.id)?.source ?? null;
    const detail = await packageDetail(res.provider.id, res.bin, { ...base, latestVersion: latest }, source);
    return c.json(detail);
  });

  r.get("/pm/:provider/outdated", async (c) => {
    const res = resolve(c.req.param("provider"));
    if (!res) return c.json({ error: "provider-unavailable" }, 503);
    const scanned = ctx.cache.peek<OutdatedRow[]>(`pm:${res.provider.id}:outdated`, OUTDATED_TTL);
    // cachedOnly: return a prior scan result without ever triggering a network
    // check, so the Updates page can stay fully on-demand. `cached` distinguishes
    // "never scanned" from "scanned, nothing outdated".
    if (c.req.query("cachedOnly") === "1") {
      return c.json({ cached: scanned !== undefined, rows: scanned ?? [] });
    }
    // Serve a recent update-scan result even for providers with no native
    // outdated check (bun/pnpm/cargo/go), keeping it past the default 60s.
    if (scanned) return c.json(scanned);
    if (!res.provider.canOutdated) return c.json([]);
    const data = await ctx.cache.get(`pm:${res.provider.id}:outdated`, () => res.provider.listOutdated(res.bin), OUTDATED_TTL);
    return c.json(data);
  });

  r.get("/pm/:provider/search", async (c) => {
    const res = resolve(c.req.param("provider"));
    if (!res) return c.json({ error: "provider-unavailable" }, 503);
    const q = c.req.query("q") ?? "";
    if (!q.trim() || !res.provider.canSearch) return c.json([]);
    try {
      return c.json(await res.provider.search(res.bin, q));
    } catch {
      return c.json({ error: "search-failed" }, 502);
    }
  });

  // CVE scan via OSV.dev — reliable for npm/PyPI/crates.io/Go ecosystems.
  r.get("/pm/:provider/cve", async (c) => {
    const res = resolve(c.req.param("provider"));
    if (!res) return c.json({ error: "provider-unavailable" }, 503);
    const eco = res.provider.osvEcosystem;
    const scan: CveScan = { provider: res.provider.id, scannable: !!eco, scannedCount: 0, findings: [] };
    if (!eco) return c.json(scan);
    try {
      const pkgs = await ctx.cache.get(`pm:${res.provider.id}:packages`, () => res.provider.listPackages(res.bin));
      scan.scannedCount = pkgs.length;
      scan.findings = await osvScan(eco, pkgs);
    } catch (e) {
      scan.error = e instanceof Error ? e.message : "scan failed";
    }
    return c.json(scan);
  });

  return r;
}

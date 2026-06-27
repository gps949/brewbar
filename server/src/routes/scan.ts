import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { AppContext } from "../context.ts";
import type { DiskUsage, OutdatedRow, Package, ProviderId } from "@brewbar/shared";
import { diskUsage } from "../brew/disk.ts";
import { scanProviderSizes } from "../providers/metadata.ts";
import { scanUpdates } from "../providers/latest.ts";

interface SizeEntry {
  id: string;
  bytes: number | null;
}

/** A size scan is a bit of work — keep the cached result for a while. */
const SIZES_TTL = 10 * 60_000;

/** Abort when the client disconnects, or after an overall deadline (safety net). */
function scanSignal(onAbort: (cb: () => void) => void, deadlineMs = 180_000): AbortSignal {
  const ac = new AbortController();
  onAbort(() => ac.abort());
  return AbortSignal.any([ac.signal, AbortSignal.timeout(deadlineMs)]);
}

/**
 * On-demand scans, streamed as Server-Sent Events so the UI can show progress
 * (like a disk cleaner). Nothing runs until the user asks. Both scans stop
 * promptly when the client disconnects.
 */
export function scanRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  r.get("/scan/sizes", async (c) => {
    const provider = (c.req.query("provider") ?? "brew") as ProviderId;
    return streamSSE(c, async (stream) => {
      const signal = scanSignal((cb) => stream.onAbort(cb));
      try {
        if (provider === "brew") {
          if (!ctx.queries || !ctx.location) {
            await stream.writeSSE({ data: JSON.stringify({ error: "brew-not-found" }) });
            return;
          }
          const pkgs = await ctx.cache.get<Package[]>("installed", () => ctx.queries!.getPackages());
          const disk = await ctx.cache.get<DiskUsage>("disk", () => diskUsage(ctx.location!.prefix), 5 * 60_000);
          const byName = new Map<string, number>();
          for (const e of disk.entries) byName.set(e.name, e.bytes);
          let total = 0;
          const acc: SizeEntry[] = [];
          for (let i = 0; i < pkgs.length; i++) {
            if (signal.aborted) break;
            const p = pkgs[i]!;
            const bytes = byName.get(p.id) ?? byName.get(p.displayName) ?? null;
            if (bytes) total += bytes;
            acc.push({ id: p.id, bytes });
            await stream.writeSSE({ data: JSON.stringify({ i: i + 1, total: pkgs.length, id: p.id, bytes }) });
          }
          if (signal.aborted) {
            if (!stream.aborted) await stream.writeSSE({ data: JSON.stringify({ error: "timeout" }) });
            return;
          }
          ctx.cache.set(`scan:sizes:brew`, { sizes: acc, totalBytes: total });
          await stream.writeSSE({ data: JSON.stringify({ done: true, totalBytes: total }) });
          return;
        }

        const res = ctx.providers.get(provider);
        if (!res) {
          await stream.writeSSE({ data: JSON.stringify({ error: "provider-unavailable" }) });
          return;
        }
        const pkgs = await ctx.cache.get<Package[]>(`pm:${provider}:packages`, () => res.provider.listPackages(res.bin));
        let total = 0;
        let i = 0;
        const acc: SizeEntry[] = [];
        await scanProviderSizes(
          provider,
          res.bin,
          pkgs,
          async (id, bytes) => {
            i += 1;
            if (bytes) total += bytes;
            acc.push({ id, bytes });
            await stream.writeSSE({ data: JSON.stringify({ i, total: pkgs.length, id, bytes }) });
          },
          signal,
        );
        if (signal.aborted) {
          if (!stream.aborted) await stream.writeSSE({ data: JSON.stringify({ error: "timeout" }) });
        } else {
          ctx.cache.set(`scan:sizes:${provider}`, { sizes: acc, totalBytes: total });
          await stream.writeSSE({ data: JSON.stringify({ done: true, totalBytes: total }) });
        }
      } catch (e) {
        await stream.writeSSE({ data: JSON.stringify({ error: e instanceof Error ? e.message : String(e) }) });
      }
    });
  });

  // Cached size-scan result (never recomputes) so revisiting a page shows the
  // last scan instead of forcing another.
  r.get("/scan/sizes/cached", (c) => {
    const provider = c.req.query("provider") ?? "brew";
    const cached = ctx.cache.peek<{ sizes: SizeEntry[]; totalBytes: number }>(`scan:sizes:${provider}`, SIZES_TTL);
    return c.json(cached ? { cached: true, ...cached } : { cached: false, sizes: [], totalBytes: 0 });
  });

  // On-demand update check: query each package's latest version from its registry
  // (non-brew only — brew has native `brew outdated`). Streams progress, and — only
  // if the scan completed without unreachable registries — writes the result into
  // the outdated cache so the Updates list and detail drawer pick it up.
  r.get("/scan/updates", async (c) => {
    const provider = c.req.query("provider") as ProviderId;
    const res = ctx.providers.get(provider);
    return streamSSE(c, async (stream) => {
      const signal = scanSignal((cb) => stream.onAbort(cb));
      // Serialize SSE writes — workers complete concurrently.
      let chain: Promise<void> = Promise.resolve();
      const emit = (o: unknown): Promise<void> => {
        chain = chain.then(() => stream.writeSSE({ data: JSON.stringify(o) }));
        return chain;
      };
      try {
        if (provider === "brew" || !res) {
          await emit({ error: "provider-unavailable" });
          return;
        }
        const pkgs = await ctx.cache.get<Package[]>(`pm:${provider}:packages`, () => res.provider.listPackages(res.bin));
        const outdated: OutdatedRow[] = [];
        let unknownCount = 0;
        await scanUpdates(
          provider,
          pkgs,
          async (i, total, row) => {
            if (row.unknown) unknownCount += 1;
            else if (row.outdated && row.latest) {
              outdated.push({ id: row.id, name: row.id, installed: row.installed ?? "", latest: row.latest });
            }
            await emit({ i, total, ...row });
          },
          signal,
        );
        if (signal.aborted) {
          if (!stream.aborted) await emit({ error: "timeout" });
          return;
        }
        // Only persist an authoritative result if every package was reachable.
        if (unknownCount === 0) ctx.cache.set(`pm:${provider}:outdated`, outdated);
        await emit({ done: true, outdated: outdated.length, unknown: unknownCount });
      } catch (e) {
        await emit({ error: e instanceof Error ? e.message : String(e) });
      }
    });
  });

  return r;
}

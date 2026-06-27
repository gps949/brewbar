import type { Package, ProviderId } from "@brewbar/shared";
import { isOutdated } from "./version.ts";

const UA = "brewbar (local package manager GUI)";

/** One package's update status from a registry query. */
export interface UpdateRow {
  id: string;
  installed: string | null;
  latest: string | null;
  outdated: boolean;
  /** True when the registry couldn't be reached / rate-limited — status unknown. */
  unknown: boolean;
}

interface FetchResult {
  data: any;
  /** Transient failure (network / 429 / 5xx) — distinct from a genuine 404. */
  unknown: boolean;
}

function combineSignal(outer: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return outer ? AbortSignal.any([outer, timeout]) : timeout;
}

async function fetchJson(url: string, signal: AbortSignal | undefined, headers?: Record<string, string>): Promise<FetchResult> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, ...headers },
      signal: combineSignal(signal, 8000),
    });
    if (res.status === 404 || res.status === 410) return { data: null, unknown: false }; // genuinely absent
    if (!res.ok) return { data: null, unknown: true }; // 429 / 5xx — don't claim up-to-date
    return { data: await res.json(), unknown: false };
  } catch (e) {
    if (signal?.aborted) throw e; // caller-requested abort — propagate to stop the scan
    return { data: null, unknown: true }; // network error / timeout
  }
}

/**
 * Latest published version for one package, via the ecosystem's registry HTTP
 * API. Returns `{ version, unknown }`: unknown=true means the registry couldn't
 * be reached (so we must NOT report the package as up-to-date).
 */
export async function fetchLatest(
  providerId: ProviderId,
  id: string,
  signal?: AbortSignal,
): Promise<{ version: string | null; unknown: boolean }> {
  switch (providerId) {
    case "npm":
    case "pnpm":
    case "bun": {
      const r = await fetchJson(`https://registry.npmjs.org/${encodeURIComponent(id)}/latest`, signal);
      return { version: r.data?.version ?? null, unknown: r.unknown };
    }
    case "pip": {
      const r = await fetchJson(`https://pypi.org/pypi/${encodeURIComponent(id)}/json`, signal);
      return { version: r.data?.info?.version ?? null, unknown: r.unknown };
    }
    case "gem": {
      const r = await fetchJson(`https://rubygems.org/api/v1/gems/${encodeURIComponent(id)}.json`, signal);
      return { version: r.data?.version ?? null, unknown: r.unknown };
    }
    case "cargo": {
      const r = await fetchJson(`https://crates.io/api/v1/crates/${encodeURIComponent(id)}`, signal);
      return { version: r.data?.crate?.max_stable_version ?? r.data?.crate?.newest_version ?? null, unknown: r.unknown };
    }
    case "go": {
      // Go module proxy: uppercase letters escaped as !<lower>; slashes are real path separators.
      const esc = id.replace(/[A-Z]/g, (c) => "!" + c.toLowerCase());
      const r = await fetchJson(`https://proxy.golang.org/${esc}/@latest`, signal);
      return { version: r.data?.Version ?? null, unknown: r.unknown };
    }
    default:
      return { version: null, unknown: false };
  }
}

/**
 * Check every package's latest version with bounded concurrency, invoking
 * `emit` as each completes. Stops promptly when `signal` aborts (client
 * disconnect / cancel). `emit` is awaited so the caller can serialize writes.
 */
export async function scanUpdates(
  providerId: ProviderId,
  packages: Package[],
  emit: (completed: number, total: number, row: UpdateRow) => Promise<void>,
  signal?: AbortSignal,
  concurrency = 8,
): Promise<void> {
  const total = packages.length;
  let next = 0;
  let completed = 0;
  async function worker(): Promise<void> {
    for (;;) {
      if (signal?.aborted) return;
      const i = next++;
      if (i >= total) return;
      const p = packages[i]!;
      let version: string | null = null;
      let unknown = false;
      try {
        ({ version, unknown } = await fetchLatest(providerId, p.id, signal));
      } catch {
        return; // aborted
      }
      if (signal?.aborted) return;
      completed += 1;
      await emit(completed, total, {
        id: p.id,
        installed: p.installedVersion,
        latest: version,
        outdated: isOutdated(p.installedVersion, version),
        unknown,
      });
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, total || 1) }, worker));
}

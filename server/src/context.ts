import { NON_BREW_PROVIDERS } from "@brewbar/shared";
import { locateBrew, type BrewLocation } from "./brew/locate.ts";
import { makeRunner } from "./brew/runCommand.ts";
import { BrewQueries } from "./brew/queries.ts";
import { BrewCache } from "./cache/store.ts";
import { CatalogService } from "./brew/catalog.ts";
import { buildCommand } from "./jobs/commandBuilder.ts";
import { JobRegistry } from "./jobs/registry.ts";
import { JobRunner, type Rebuild, type RunnerSink } from "./jobs/runner.ts";
import { ProviderRegistry } from "./providers/registry.ts";
import { toBuiltCommand } from "./providers/types.ts";
import { HistoryStore } from "./history.ts";
import { WsHub } from "./ws/hub.ts";

const NON_BREW_SET = new Set<string>(NON_BREW_PROVIDERS);

/** Expand a job's `affects` tokens to the concrete (namespaced) cache keys to delete. */
export function expandServerKeys(affects: string[]): string[] {
  const keys = new Set<string>(affects);
  for (const a of affects) {
    if (a === "installed") {
      keys.add("disk");
      keys.add("scan:sizes:brew");
    }
    if (NON_BREW_SET.has(a)) {
      keys.add(`pm:${a}:packages`);
      keys.add(`pm:${a}:outdated`);
      keys.add(`scan:sizes:${a}`);
    }
  }
  return [...keys];
}

export interface AppSettings {
  dependentsCheck: boolean;
  analytics: boolean;
  greedyDefault: boolean;
}

export interface AppContext {
  token: string;
  location: BrewLocation | null;
  settings: AppSettings;
  queries: BrewQueries | null;
  cache: BrewCache;
  catalog: CatalogService;
  providers: ProviderRegistry;
  registry: JobRegistry;
  runner: JobRunner;
  hub: WsHub;
  history: HistoryStore | null;
  /** Resolve a request into its command (for preview, without running). */
  rebuild: Rebuild;
}

export interface ContextOptions {
  /** SQLite path for job history. Omit to disable persistence (e.g. tests). */
  historyPath?: string;
}

const DEFAULT_SETTINGS: AppSettings = {
  dependentsCheck: false,
  analytics: false,
  greedyDefault: false,
};

export function createContext(overrides: Partial<AppContext> = {}, opts: ContextOptions = {}): AppContext {
  const token = overrides.token ?? crypto.randomUUID();
  const location = overrides.location !== undefined ? overrides.location : locateBrew();
  const settings = { ...DEFAULT_SETTINGS };
  const cache = overrides.cache ?? new BrewCache();
  const catalog = overrides.catalog ?? new CatalogService();
  const registry = overrides.registry ?? new JobRegistry();
  const providers = overrides.providers ?? new ProviderRegistry();
  const history =
    overrides.history !== undefined ? overrides.history : opts.historyPath ? new HistoryStore(opts.historyPath) : null;

  let runner: JobRunner;

  const hub =
    overrides.hub ??
    new WsHub({
      listJobs: () => registry.list(),
      getLog: (id) => registry.getLog(id),
      cancel: (id) => runner.cancel(id),
      retry: (id) => void runner.retry(id),
      ptyInput: (id, d) => runner.writeStdin(id, d),
      ptyResize: (id, c, r) => runner.resize(id, c, r),
    });

  let queries: BrewQueries | null = overrides.queries ?? null;
  if (location && !queries) queries = new BrewQueries(makeRunner(location.path));

  const sink: RunnerSink = {
    log: (id, lines) => hub.queueLog(id, lines),
    pty: (id, data) => hub.broadcast({ type: "pty-data", jobId: id, data }),
    status: () => hub.broadcast({ type: "queue-update", jobs: registry.list() }),
    done: (job) => {
      hub.flush();
      // Expand affects to the actual (namespaced) server cache keys before
      // deleting — a non-brew job's affects is just [providerId], and brew
      // package changes also invalidate disk/size caches. The original affects
      // are still broadcast to the client (which has its own key mapping).
      cache.invalidate(expandServerKeys(job.affects));
      hub.broadcast({ type: "job-done", jobId: job.id, status: job.status, affects: job.affects });
      hub.broadcast({ type: "queue-update", jobs: registry.list() });
      history?.record(job);
    },
  };

  // Dispatch a request to brew or a provider, resolving the binary to run.
  const rebuild: Rebuild = (req) => {
    if (req.provider === "brew") {
      if (!location) return null;
      return { built: buildCommand(req.spec), bin: location.path };
    }
    const r = providers.get(req.provider);
    if (!r) return null;
    return { built: toBuiltCommand(r.provider, r.provider.build(req.action, req.ids ?? [])), bin: r.bin };
  };

  runner =
    overrides.runner ??
    new JobRunner(registry, { dependentsCheck: settings.dependentsCheck, analytics: settings.analytics }, sink, rebuild);

  return { token, location, settings, queries, cache, catalog, providers, registry, runner, hub, history, rebuild };
}

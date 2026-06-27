type Entry = { value: unknown; at: number };

/**
 * TTL cache for read query results, with explicit invalidation that notifies
 * listeners (the WS hub broadcasts invalidations so the frontend refetches).
 */
export class BrewCache {
  private entries = new Map<string, Entry>();
  private listeners = new Set<(keys: string[]) => void>();

  constructor(private readonly defaultTtlMs = 60_000) {}

  async get<T>(key: string, loader: () => Promise<T>, ttlMs = this.defaultTtlMs): Promise<T> {
    const e = this.entries.get(key);
    if (e && Date.now() - e.at < ttlMs) return e.value as T;
    const value = await loader();
    this.entries.set(key, { value, at: Date.now() });
    return value;
  }

  set(key: string, value: unknown): void {
    this.entries.set(key, { value, at: Date.now() });
  }

  /** Return a cached value without computing it on a miss (undefined if absent/stale). */
  peek<T>(key: string, ttlMs = this.defaultTtlMs): T | undefined {
    const e = this.entries.get(key);
    if (e && Date.now() - e.at < ttlMs) return e.value as T;
    return undefined;
  }

  invalidate(keys: string[]): void {
    for (const k of keys) this.entries.delete(k);
    for (const fn of this.listeners) fn(keys);
  }

  invalidateAll(): void {
    const keys = [...this.entries.keys()];
    this.entries.clear();
    for (const fn of this.listeners) fn(keys);
  }

  onInvalidate(fn: (keys: string[]) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

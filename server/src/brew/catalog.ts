import type { CatalogEntry } from "@brewbar/shared";

const FORMULA_URL = "https://formulae.brew.sh/api/formula.json";
const CASK_URL = "https://formulae.brew.sh/api/cask.json";

interface RawFormula {
  name: string;
  desc: string | null;
  homepage: string;
  versions: { stable: string | null };
  tap?: string;
}
interface RawCask {
  token: string;
  name: string[];
  desc: string | null;
  homepage: string;
  version: string;
  tap?: string;
}

/** Build a flat catalog index from the two brew.sh JSON payloads. (Pure) */
export function buildCatalogIndex(
  formulae: RawFormula[],
  casks: RawCask[],
  installedIds: Set<string> = new Set(),
): CatalogEntry[] {
  const entries: CatalogEntry[] = [];
  for (const f of formulae) {
    entries.push({
      id: f.name,
      provider: "brew",
      kind: "formula",
      displayName: f.name,
      desc: f.desc,
      homepage: f.homepage ?? null,
      version: f.versions?.stable ?? null,
      tap: f.tap ?? "homebrew/core",
      installed: installedIds.has(f.name),
    });
  }
  for (const c of casks) {
    entries.push({
      id: c.token,
      provider: "brew",
      kind: "cask",
      displayName: c.name?.[0] ?? c.token,
      desc: c.desc,
      homepage: c.homepage ?? null,
      version: c.version ?? null,
      tap: c.tap ?? "homebrew/cask",
      installed: installedIds.has(c.token),
    });
  }
  return entries;
}

/** Score an entry against a query. Higher is better; 0 means no match. (Pure) */
export function scoreEntry(entry: CatalogEntry, q: string): number {
  const query = q.toLowerCase().trim();
  if (!query) return 0;
  const id = entry.id.toLowerCase();
  const name = entry.displayName.toLowerCase();
  const desc = (entry.desc ?? "").toLowerCase();

  if (id === query || name === query) return 100;
  if (id.startsWith(query)) return 80;
  if (name.startsWith(query)) return 70;
  if (id.includes(query)) return 50;
  if (name.includes(query)) return 40;
  if (desc.includes(query)) return 20;
  return 0;
}

export function searchCatalog(entries: CatalogEntry[], q: string, limit = 50): CatalogEntry[] {
  return entries
    .map((e) => ({ e, s: scoreEntry(e, q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.e.id.localeCompare(b.e.id))
    .slice(0, limit)
    .map((x) => x.e);
}

export type FetchJson = (url: string) => Promise<unknown>;

/** Catalog service: fetches + caches the brew.sh index (TTL ~24h). */
export class CatalogService {
  private index: CatalogEntry[] | null = null;
  private fetchedAt = 0;

  constructor(
    private readonly fetchJson: FetchJson = async (url) => (await fetch(url)).json(),
    private readonly ttlMs = 24 * 60 * 60 * 1000,
  ) {}

  async load(installedIds: Set<string> = new Set(), force = false): Promise<CatalogEntry[]> {
    const fresh = this.index && Date.now() - this.fetchedAt < this.ttlMs;
    if (fresh && !force) {
      // refresh installed flags cheaply against cached index
      return this.index!.map((e) => ({ ...e, installed: installedIds.has(e.id) }));
    }
    const [formulae, casks] = await Promise.all([
      this.fetchJson(FORMULA_URL) as Promise<RawFormula[]>,
      this.fetchJson(CASK_URL) as Promise<RawCask[]>,
    ]);
    this.index = buildCatalogIndex(formulae, casks, installedIds);
    this.fetchedAt = Date.now();
    return this.index;
  }

  async search(q: string, installedIds: Set<string> = new Set(), limit = 50): Promise<CatalogEntry[]> {
    const entries = await this.load(installedIds);
    return searchCatalog(entries, q, limit);
  }
}

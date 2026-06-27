import type { InstalledInfo, OutdatedInfo, Package, Service, Tap, CleanupPreview } from "@brewbar/shared";
import type { Runner } from "./runCommand.ts";
import {
  parseCleanupDryRun,
  parseConfig,
  parseInfo,
  parseLeaves,
  parseOutdated,
  parseServices,
  parseTaps,
  toPackages,
} from "./parse.ts";

/** Read-only brew queries. Each maps a command to a typed model. */
export class BrewQueries {
  constructor(private readonly run: Runner) {}

  async getInstalled(): Promise<InstalledInfo> {
    const r = await this.run(["info", "--json=v2", "--installed"]);
    return parseInfo(r.stdout);
  }

  async getOutdated(): Promise<OutdatedInfo> {
    const r = await this.run(["outdated", "--json=v2", "--greedy"]);
    return parseOutdated(r.stdout);
  }

  async getLeaves(): Promise<string[]> {
    const r = await this.run(["leaves", "--installed-on-request"]);
    return parseLeaves(r.stdout);
  }

  async getServices(): Promise<Service[]> {
    const r = await this.run(["services", "list", "--json"], { allowFailure: true });
    if (!r.stdout.trim().startsWith("[")) return [];
    return parseServices(r.stdout);
  }

  async getTaps(): Promise<Tap[]> {
    const r = await this.run(["tap"]);
    return parseTaps(r.stdout);
  }

  async getConfig(): Promise<Record<string, string>> {
    const r = await this.run(["config"]);
    return parseConfig(r.stdout);
  }

  async getCacheRoot(): Promise<string> {
    const r = await this.run(["--cache"]);
    return r.stdout.trim();
  }

  async getUses(name: string): Promise<string[]> {
    const r = await this.run(["uses", "--installed", name], { allowFailure: true });
    return parseLeaves(r.stdout);
  }

  async getDepsTree(name: string): Promise<string> {
    const r = await this.run(["deps", "--tree", "--installed", name], { allowFailure: true });
    return r.stdout;
  }

  async getCleanupPreview(): Promise<CleanupPreview> {
    const r = await this.run(["cleanup", "-n"], { allowFailure: true });
    return parseCleanupDryRun(`${r.stdout}\n${r.stderr}`);
  }

  /** Unified package list: installed info + leaves + outdated names. */
  async getPackages(): Promise<Package[]> {
    const [info, leaves, outdated] = await Promise.all([
      this.getInstalled(),
      this.getLeaves(),
      this.getOutdated(),
    ]);
    const outdatedNames = new Set<string>([
      ...outdated.formulae.map((f) => f.name),
      ...outdated.casks.map((c) => c.name),
    ]);
    return toPackages(info, leaves, outdatedNames);
  }
}

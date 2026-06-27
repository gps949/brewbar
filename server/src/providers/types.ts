import type { BuiltCommand, CatalogEntry, GenericAction, OutdatedRow, Package, ProviderId } from "@brewbar/shared";
import { isOutdated } from "./version.ts";

export type { OutdatedRow };

export interface DetectResult {
  available: boolean;
  bin: string | null;
  version: string | null;
}

/** Result of building a generic command (before bin/preview are attached). */
export interface ProviderBuild {
  argv: string[];
  needsPty: boolean;
  destructive: boolean;
  dryRunnable: boolean;
}

export interface Provider {
  id: ProviderId;
  label: string;
  /** Display name of the CLI (npm, pip3, cargo, go). */
  cmd: string;
  scope: string;
  actions: GenericAction[];
  canOutdated: boolean;
  canSearch: boolean;
  /** OSV.dev ecosystem for CVE scanning, or null if unsupported. */
  osvEcosystem: string | null;
  detect(): Promise<DetectResult>;
  listPackages(bin: string): Promise<Package[]>;
  listOutdated(bin: string): Promise<OutdatedRow[]>;
  search(bin: string, q: string): Promise<CatalogEntry[]>;
  build(action: GenericAction, ids: string[]): ProviderBuild;
}

/** Wrap a provider's build result into a full BuiltCommand. */
export function toBuiltCommand(p: Provider, b: ProviderBuild): BuiltCommand {
  return {
    argv: b.argv,
    preview: `${p.cmd} ${b.argv.join(" ")}`,
    needsPty: b.needsPty,
    sudo: false,
    destructive: b.destructive,
    dryRunnable: b.dryRunnable,
    affects: [p.id],
  };
}

export function pkg(provider: ProviderId, id: string, installed: string | null, latest: string | null, desc: string | null = null): Package {
  return {
    id,
    provider,
    kind: "global",
    displayName: id,
    tap: null,
    desc,
    homepage: "",
    installedVersion: installed,
    latestVersion: latest,
    outdated: isOutdated(installed, latest),
    pinned: false,
    deprecated: false,
    disabled: false,
    installedOnRequest: true,
    isDependencyOnly: false,
    installTime: null,
    caveats: null,
  };
}

export function catalogEntry(provider: ProviderId, id: string, version: string | null, desc: string | null): CatalogEntry {
  return { id, provider, kind: "global", displayName: id, desc, homepage: null, version, tap: null, installed: false };
}

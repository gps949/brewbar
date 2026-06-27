import type {
  BrewKind,
  CatalogEntry,
  CommandSpec,
  GenericAction,
  JobRequest,
  NonBrewProvider,
  Package,
} from "@brewbar/shared";

/** A brew CommandSpec or a full JobRequest. */
export type SpecOrRequest = JobRequest | CommandSpec;

/** Normalize a brew spec or a request into a JobRequest. */
export function toRequest(x: SpecOrRequest): JobRequest {
  return "provider" in x ? x : { provider: "brew", spec: x };
}

export type PkgAction = "install" | "uninstall" | "upgrade";

/** Build a JobRequest for an action on an installed package (brew or generic). */
export function packageAction(pkg: Package, action: PkgAction): JobRequest {
  if (pkg.provider === "brew") {
    const kind = pkg.kind as BrewKind;
    return { provider: "brew", spec: { type: action, kind, ids: [pkg.id] } };
  }
  return { provider: pkg.provider as NonBrewProvider, action: action as GenericAction, ids: [pkg.id] };
}

/** Build an install request for a catalog search result (brew or generic). */
export function installEntry(entry: CatalogEntry): JobRequest {
  if (entry.provider === "brew") {
    return { provider: "brew", spec: { type: "install", kind: entry.kind as BrewKind, ids: [entry.id] } };
  }
  return { provider: entry.provider as NonBrewProvider, action: "install", ids: [entry.id] };
}

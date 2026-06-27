import type { ProviderId, ProviderMeta } from "@brewbar/shared";
import type { Provider } from "./types.ts";
import { npmProvider } from "./npm.ts";
import { pipProvider } from "./pip.ts";
import { cargoProvider } from "./cargo.ts";
import { goProvider } from "./go.ts";
import { bunProvider } from "./bun.ts";
import { pnpmProvider } from "./pnpm.ts";
import { gemProvider } from "./gem.ts";
import { detectSource } from "./metadata.ts";

export interface ResolvedProvider {
  provider: Provider;
  bin: string;
}

const ALL: Provider[] = [npmProvider, pnpmProvider, bunProvider, pipProvider, gemProvider, cargoProvider, goProvider];

/** Detects which non-brew providers are available and resolves their binaries. */
export class ProviderRegistry {
  private resolved = new Map<ProviderId, ResolvedProvider>();
  private metaById = new Map<ProviderId, ProviderMeta>();

  async detectAll(): Promise<void> {
    await Promise.all(
      ALL.map(async (p) => {
        const d = await p.detect().catch(() => ({ available: false, bin: null, version: null }));
        const available = d.available && !!d.bin;
        const source = available && d.bin ? await detectSource(p.id, d.bin).catch(() => null) : null;
        this.metaById.set(p.id, {
          id: p.id,
          label: p.label,
          available,
          version: d.version,
          bin: d.bin,
          scope: p.scope,
          actions: p.actions,
          canOutdated: p.canOutdated,
          canSearch: p.canSearch,
          osvEcosystem: p.osvEcosystem,
          source,
        });
        if (available && d.bin) this.resolved.set(p.id, { provider: p, bin: d.bin });
      }),
    );
  }

  metas(): ProviderMeta[] {
    return [...this.metaById.values()];
  }

  get(id: ProviderId): ResolvedProvider | undefined {
    return this.resolved.get(id);
  }
}

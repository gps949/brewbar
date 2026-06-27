import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Download, Check } from "lucide-react";
import type { ProviderId } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { PageHeader } from "./_shared.tsx";
import { ProviderSwitcher, useProviders } from "@/components/ProviderSwitcher.tsx";
import { Input, Badge, Loading, EmptyState } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useCommandStore } from "@/store/commandStore.ts";
import { useUiStore } from "@/store/uiStore.ts";
import { installEntry } from "@/lib/request.ts";
import { useT, useProviderText } from "@/i18n/index.ts";

export function Discover() {
  const t = useT();
  const pt = useProviderText();
  const openCmd = useCommandStore((s) => s.open);
  const provider = useUiStore((s) => s.provider);
  const isBrew = provider === "brew";
  const { data: providers } = useProviders();
  const meta = providers?.find((p) => p.id === provider);
  const canSearch = isBrew || (meta?.canSearch ?? false);

  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(id);
  }, [q]);

  const { data, isFetching } = useQuery({
    queryKey: ["discover", provider, debounced],
    queryFn: () => (isBrew ? api.discover(debounced) : api.pmSearch(provider, debounced)),
    enabled: canSearch && debounced.length > 0,
  });

  return (
    <div>
      <PageHeader title={t("nav.discover")} subtitle={meta ? pt.scope(meta.id, meta.scope) : t("discover.subtitle")} />
      <div className="mb-4 max-w-md">
        <ProviderSwitcher />
      </div>

      {!canSearch ? (
        <InstallByName provider={provider} />
      ) : (
        <>
          <div className="relative mb-4 max-w-lg">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("discover.searchPlaceholder")} className="h-11 pl-9 text-base" />
          </div>
          {!debounced ? (
            <EmptyState title={t("discover.typeToSearch")} icon={<Search className="size-6" />} />
          ) : isFetching && !data ? (
            <Loading />
          ) : !data || data.length === 0 ? (
            <EmptyState title={`${t("discover.noResultsPrefix")}“${debounced}”`} />
          ) : (
            <div className="divide-y rounded-lg border">
              {data.map((e) => (
                <div key={`${e.provider}:${e.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-accent/30">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 truncate font-medium">{e.displayName}</span>
                      {e.kind === "cask" && <Badge variant="info">{t("common.cask")}</Badge>}
                      {e.version && <span className="text-xs text-muted-foreground tabular-nums">{e.version}</span>}
                    </div>
                    {e.desc && <p className="truncate text-xs text-muted-foreground">{e.desc}</p>}
                  </div>
                  {e.installed ? (
                    <Badge variant="success" className="shrink-0">
                      <Check className="mr-1 size-3" /> {t("discover.installed")}
                    </Badge>
                  ) : (
                    <Button size="sm" className="shrink-0" onClick={() => openCmd(installEntry(e), `${t("common.install")} ${e.displayName}`)}>
                      <Download /> {t("common.install")}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** For providers without search (pip, go, bun, pnpm): install by exact name/module. */
function InstallByName({ provider }: { provider: ProviderId }) {
  const t = useT();
  const openCmd = useCommandStore((s) => s.open);
  const [name, setName] = useState("");
  const hint = provider === "go" ? t("discover.hintGo") : t("discover.hintName");
  return (
    <form
      className="max-w-lg space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && provider !== "brew") openCmd({ provider, action: "install", ids: [name.trim()] }, `${t("common.install")} ${name.trim()}`);
      }}
    >
      <p className="text-sm text-muted-foreground">{provider} {t("discover.noCatalogSearch")} {hint}.</p>
      <div className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={hint} className="font-mono" />
        <Button type="submit" disabled={!name.trim()}>
          <Download /> {t("common.install")}
        </Button>
      </div>
    </form>
  );
}

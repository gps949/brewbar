import { Download, RefreshCw, Check, X } from "lucide-react";
import type { JobRequest, ProviderId } from "@brewbar/shared";
import { PageHeader } from "./_shared.tsx";
import { useProviders } from "@/components/ProviderSwitcher.tsx";
import { Card, CardContent, Badge, Loading } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useCommandStore } from "@/store/commandStore.ts";
import { useT, useProviderText } from "@/i18n/index.ts";

const ICON: Record<ProviderId, string> = {
  brew: "🍺", npm: "📦", pip: "🐍", cargo: "🦀", go: "🐹", bun: "🥟", pnpm: "🧶", gem: "💎",
};

/** How to self-update each manager (where it has a sensible native path). */
const SELF_UPDATE: Partial<Record<ProviderId, JobRequest>> = {
  brew: { provider: "brew", spec: { type: "update" } },
  npm: { provider: "npm", action: "upgrade", ids: ["npm"] },
  pnpm: { provider: "pnpm", action: "upgrade", ids: ["pnpm"] },
  pip: { provider: "pip", action: "upgrade", ids: ["pip"] },
};

/** Homebrew formula that provides each manager (for installing missing ones). */
const BREW_FORMULA: Partial<Record<ProviderId, string>> = {
  npm: "node", pnpm: "pnpm", bun: "bun", pip: "python", gem: "ruby", cargo: "rust", go: "go",
};

export function Managers() {
  const t = useT();
  const pt = useProviderText();
  const openCmd = useCommandStore((s) => s.open);
  const { data, isLoading } = useProviders();
  if (isLoading) return <Loading />;
  const metas = data ?? [];
  const brewAvailable = metas.find((m) => m.id === "brew")?.available ?? false;

  return (
    <div>
      <PageHeader title={t("nav.managers")} subtitle={t("managers.subtitle")} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {metas.map((m) => {
          const selfUpdate = SELF_UPDATE[m.id];
          const formula = BREW_FORMULA[m.id];
          const label = pt.label(m.id, m.label);
          return (
            <Card key={m.id}>
              <CardContent className="flex items-center gap-3 p-4">
                <span className="shrink-0 text-2xl">{ICON[m.id]}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 truncate font-medium">{label}</span>
                    {m.available ? (
                      <Badge variant="success" className="shrink-0 gap-1 whitespace-nowrap">
                        <Check className="size-3" />
                        {t("managers.installed")}
                      </Badge>
                    ) : (
                      <Badge variant="muted" className="shrink-0 gap-1 whitespace-nowrap">
                        <X className="size-3" />
                        {t("managers.notInstalled")}
                      </Badge>
                    )}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {m.available && m.version
                      ? `v${m.version} · ${pt.scope(m.id, m.scope)}`
                      : pt.scope(m.id, m.scope)}
                  </div>
                  {m.available && m.source && (
                    <div className="truncate text-xs text-muted-foreground/80">
                      {t("drawer.source")}: {m.source}
                    </div>
                  )}
                </div>
                {m.available && selfUpdate && (
                  <Button className="shrink-0" size="sm" variant="outline" onClick={() => openCmd(selfUpdate, `${t("common.update")} ${label}`)}>
                    <RefreshCw /> {t("common.update")}
                  </Button>
                )}
                {!m.available && formula && brewAvailable && (
                  <Button className="shrink-0" size="sm" onClick={() => openCmd({ provider: "brew", spec: { type: "install", kind: "formula", ids: [formula] } }, `${t("common.install")} ${label} (brew)`)}>
                    <Download /> {t("common.install")}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

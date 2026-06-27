import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { RefreshCw, ArrowUpCircle, Trash2, Package, AppWindow, GitBranch } from "lucide-react";
import type { ProviderId } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { Card, CardContent, CardHeader, CardTitle, Loading } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useProviders } from "@/components/ProviderSwitcher.tsx";
import { useSubmitJob } from "@/lib/useJobs.ts";
import { useUiStore } from "@/store/uiStore.ts";
import { useT, useProviderText } from "@/i18n/index.ts";

const PM_ICON: Record<ProviderId, string> = { brew: "🍺", npm: "📦", pip: "🐍", cargo: "🦀", go: "🐹", bun: "🥟", pnpm: "🧶", gem: "💎" };

function PackageManagers() {
  const t = useT();
  const pt = useProviderText();
  const navigate = useNavigate();
  const setProvider = useUiStore((s) => s.setProvider);
  const { data } = useProviders();
  const available = (data ?? []).filter((p) => p.available);
  if (available.length <= 1) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("dashboard.packageManagers")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {available.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              setProvider(p.id);
              navigate("/installed");
            }}
            className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-accent/50"
            title={pt.scope(p.id, p.scope)}
          >
            <span className="text-lg">{PM_ICON[p.id]}</span>
            <span className="font-medium">{pt.label(p.id, p.label)}</span>
            {p.version && <span className="text-xs text-muted-foreground">{p.version}</span>}
          </button>
        ))}
      </CardContent>
    </Card>
  );
}

function Stat({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: number | string; accent?: boolean }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={`grid size-10 place-items-center rounded-md ${accent ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>
          {icon}
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums">{value}</div>
          <div className="text-xs text-muted-foreground">{label}</div>
        </div>
      </CardContent>
    </Card>
  );
}

export function Dashboard() {
  const t = useT();
  const submit = useSubmitJob();
  const { data, isLoading } = useQuery({ queryKey: ["system"], queryFn: api.system });

  if (isLoading) return <Loading />;
  if (!data?.brewFound) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">brewbar</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("dashboard.notFound")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{t("nav.dashboard")}</h1>
          <p className="truncate text-sm text-muted-foreground">
            Homebrew {data.config.HOMEBREW_VERSION ?? ""} · {data.prefix} · {data.arch}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 sm:shrink-0">
          <Button variant="outline" onClick={() => submit({ type: "update" }, { label: t("cmd.updateHomebrew") })}>
            <RefreshCw /> {t("common.update")}
          </Button>
          <Button onClick={() => submit({ type: "upgrade" }, { label: t("updates.upgradeAll") })}>
            <ArrowUpCircle /> {t("updates.upgradeAll")}
          </Button>
          <Button variant="secondary" onClick={() => submit({ type: "cleanup" }, { label: t("cmd.cleanup") })}>
            <Trash2 /> {t("maintenance.cleanup")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat icon={<Package />} label={t("common.formulae")} value={data.counts.formulae} />
        <Stat icon={<AppWindow />} label={t("common.casks")} value={data.counts.casks} />
        <Stat icon={<ArrowUpCircle />} label={t("common.outdated")} value={data.counts.outdated} accent={data.counts.outdated > 0} />
        <Stat icon={<GitBranch />} label={t("nav.taps")} value={data.counts.taps} />
      </div>

      <PackageManagers />
    </div>
  );
}

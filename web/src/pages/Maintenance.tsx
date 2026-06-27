import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trash2, Sparkles, Stethoscope, HardDrive, PieChart } from "lucide-react";
import { api } from "@/lib/api.ts";
import { PageHeader } from "./_shared.tsx";
import { Card, CardContent, CardHeader, CardTitle, Spinner } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useCommandStore } from "@/store/commandStore.ts";
import { formatBytes } from "@/lib/utils.ts";
import { useT } from "@/i18n/index.ts";

function DiskUsageCard() {
  const t = useT();
  const [show, setShow] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ["disk"], queryFn: api.disk, enabled: show });
  const top = data?.entries.slice(0, 15) ?? [];
  const max = top[0]?.bytes ?? 1;
  return (
    <Card className="md:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PieChart className="size-4" /> {t("maintenance.diskUsage")}
          {data && <span className="ml-2 text-sm font-normal text-muted-foreground">{formatBytes(data.totalBytes)} {t("maintenance.totalSuffix")}</span>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!show ? (
          <Button variant="outline" onClick={() => setShow(true)}>
            <PieChart /> {t("maintenance.analyzeDisk")}
          </Button>
        ) : isLoading ? (
          <Spinner />
        ) : (
          <div className="space-y-1.5">
            {top.map((e) => (
              <div key={`${e.kind}:${e.name}`} className="flex items-center gap-3 text-sm">
                <span className="w-44 shrink-0 truncate">{e.name}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.max(2, (e.bytes / max) * 100)}%` }} />
                </div>
                <span className="w-16 shrink-0 text-right tabular-nums text-muted-foreground">{formatBytes(e.bytes)}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function Maintenance() {
  const t = useT();
  const openCmd = useCommandStore((s) => s.open);
  const { data: preview, isLoading } = useQuery({ queryKey: ["cleanup-preview"], queryFn: api.cleanupPreview });

  return (
    <div>
      <PageHeader title={t("nav.maintenance")} subtitle={t("maintenance.subtitle")} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HardDrive className="size-4" /> {t("maintenance.cleanup")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("maintenance.reclaimable")}:{" "}
              <span className="font-semibold text-foreground">
                {isLoading ? <Spinner /> : (preview?.freeable ?? "0B")}
              </span>
              {preview && preview.paths.length > 0 && (
                <span className="text-muted-foreground"> · {preview.paths.length} {t("maintenance.itemsSuffix")}</span>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => openCmd({ type: "cleanup" }, t("cmd.cleanupCache"))}>
                <Trash2 /> {t("maintenance.cleanup")}
              </Button>
              <Button variant="outline" onClick={() => openCmd({ type: "cleanup", variant: "prune-all" }, t("cmd.cleanupPruneAll"))}>
                {t("maintenance.pruneAll")}
              </Button>
              <Button variant="outline" onClick={() => openCmd({ type: "cleanup", variant: "scrub" }, t("cmd.cleanupScrub"))}>
                {t("maintenance.scrub")}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-4" /> {t("maintenance.autoremove")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{t("maintenance.autoremoveDesc")}</p>
            <Button variant="outline" onClick={() => openCmd({ type: "autoremove" }, t("cmd.autoremoveOrphans"))}>
              <Sparkles /> {t("maintenance.autoremove")}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Stethoscope className="size-4" /> brew doctor
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{t("maintenance.doctorDesc")}</p>
            <Button variant="outline" onClick={() => openCmd({ type: "doctor" }, "brew doctor")}>
              <Stethoscope /> {t("maintenance.doctor")}
            </Button>
          </CardContent>
        </Card>

        <DiskUsageCard />
      </div>
    </div>
  );
}

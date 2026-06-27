import { useQuery } from "@tanstack/react-query";
import { Play, Square, RotateCw } from "lucide-react";
import type { Service, ServiceStatus } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { PageHeader } from "./_shared.tsx";
import { Loading, EmptyState } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useSubmitJob } from "@/lib/useJobs.ts";
import { useT } from "@/i18n/index.ts";
import { cn } from "@/lib/utils.ts";

const dot: Record<ServiceStatus, string> = {
  started: "bg-success",
  error: "bg-destructive",
  scheduled: "bg-info",
  stopped: "bg-muted-foreground/50",
  none: "bg-muted-foreground/30",
  other: "bg-muted-foreground/40",
  unknown: "bg-muted-foreground/30",
};

export function Services() {
  const t = useT();
  const submit = useSubmitJob();
  const { data, isLoading } = useQuery({ queryKey: ["services"], queryFn: api.services });

  if (isLoading) return <Loading />;
  const services = data ?? [];

  return (
    <div>
      <PageHeader
        title={t("nav.services")}
        subtitle={services.length ? `${services.length} ${t("services.servicesSuffix")} · ${t("services.subtitle")}` : t("services.subtitle")}
      />
      {services.length === 0 ? (
        <EmptyState title={t("common.empty")} hint={t("services.emptyHint")} />
      ) : (
        <div className="divide-y rounded-lg border">
          {services.map((s: Service) => (
            <div key={s.name} className="flex items-center gap-3 px-3 py-2.5 hover:bg-accent/30">
              <span className={cn("size-2.5 shrink-0 rounded-full", dot[s.status])} title={t(`serviceStatus.${s.status}`)} />
              <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
              <span className="text-xs capitalize text-muted-foreground">{t(`serviceStatus.${s.status}`)}</span>
              {s.user && <span className="text-xs text-muted-foreground">· {s.user}</span>}
              <div className="ml-auto flex shrink-0 gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={s.status === "started"}
                  onClick={() => submit({ type: "service", action: "start", name: s.name }, { label: `${t("services.start")} ${s.name}` })}
                >
                  <Play /> {t("services.start")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => submit({ type: "service", action: "restart", name: s.name }, { label: `${t("services.restart")} ${s.name}` })}
                >
                  <RotateCw /> {t("services.restart")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={s.status !== "started" && s.status !== "error" && s.status !== "scheduled"}
                  onClick={() => submit({ type: "service", action: "stop", name: s.name }, { label: `${t("services.stop")} ${s.name}` })}
                >
                  <Square /> {t("services.stop")}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

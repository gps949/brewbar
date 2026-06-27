import { useQuery } from "@tanstack/react-query";
import type { HistoryRow, JobStatus } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { PageHeader } from "./_shared.tsx";
import { Badge, Loading, EmptyState } from "@/components/ui/primitives.tsx";
import { useT } from "@/i18n/index.ts";

const statusVariant: Record<JobStatus, "success" | "danger" | "warning" | "muted" | "info"> = {
  succeeded: "success",
  failed: "danger",
  cancelled: "warning",
  queued: "muted",
  running: "info",
};

export function History() {
  const t = useT();
  const { data, isLoading } = useQuery({ queryKey: ["history"], queryFn: api.history });

  if (isLoading) return <Loading />;
  const rows = data ?? [];

  return (
    <div>
      <PageHeader title={t("history.title")} subtitle={`${rows.length} ${t("history.subtitleSuffix")}`} />
      {rows.length === 0 ? (
        <EmptyState title={t("history.empty")} hint={t("history.emptyHint")} />
      ) : (
        <div className="divide-y rounded-lg border">
          {rows.map((h: HistoryRow) => (
            <div key={h.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-accent/30">
              <Badge variant={statusVariant[h.status]} className="shrink-0">
                {t(`jobStatus.${h.status}`)}
              </Badge>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{h.label}</div>
                <code className="block truncate text-xs text-muted-foreground">{h.preview}</code>
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">
                {h.endedAt ? new Date(h.endedAt).toLocaleString() : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

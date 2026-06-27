import { ChevronDown, ChevronUp, Terminal as TermIcon, X, RotateCw, Clock } from "lucide-react";
import { Link } from "react-router-dom";
import { Console } from "./Console.tsx";
import { Button } from "./ui/button.tsx";
import { Badge } from "./ui/primitives.tsx";
import { useUiStore } from "@/store/uiStore.ts";
import { useQueueStore, activeCount } from "@/store/queueStore.ts";
import { wsClient } from "@/app/ws.ts";
import { useT } from "@/i18n/index.ts";
import { cn } from "@/lib/utils.ts";

const statusColor: Record<string, string> = {
  queued: "muted",
  running: "info",
  succeeded: "success",
  failed: "danger",
  cancelled: "warning",
};

export function ConsoleDock() {
  const t = useT();
  const open = useUiStore((s) => s.consoleOpen);
  const setOpen = useUiStore((s) => s.setConsoleOpen);
  const activeJobId = useUiStore((s) => s.activeJobId);
  const focusJob = useUiStore((s) => s.focusJob);
  const jobs = useQueueStore((s) => s.jobs);
  const running = activeCount(jobs);
  const active = jobs.find((j) => j.id === activeJobId);

  return (
    <div className="flex flex-col border-t bg-card/60 backdrop-blur">
      <div className="flex h-9 shrink-0 items-center gap-2 pr-2 text-sm">
        <button className="flex h-full min-w-0 flex-1 items-center gap-2 px-3 hover:bg-accent/40" onClick={() => setOpen(!open)}>
          <TermIcon className="size-4 text-muted-foreground" />
          <span className="font-medium">{t("console.title")}</span>
          {running > 0 && <Badge variant="info">{running} {t("console.queue")}</Badge>}
          {active && <span className="ml-1 min-w-0 flex-1 truncate text-xs text-muted-foreground">— {active.label}</span>}
          <span className="ml-auto text-muted-foreground">
            {open ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
          </span>
        </button>
        <Link
          to="/history"
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent/50 hover:text-foreground"
          title={t("console.historyTitle")}
        >
          <Clock className="size-3.5" /> {t("console.history")}
        </Link>
      </div>

      {open && (
        <div className="flex h-72 min-h-0">
          {/* Queue list */}
          <div className="w-40 shrink-0 overflow-y-auto border-r p-2 sm:w-56">
            {jobs.length === 0 && (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">{t("common.empty")}</p>
            )}
            {jobs.map((j) => (
              <button
                key={j.id}
                onClick={() => focusJob(j.id)}
                className={cn(
                  "mb-1 flex w-full flex-col items-start gap-1 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent/50",
                  j.id === activeJobId && "bg-accent",
                )}
              >
                <span className="flex w-full items-center gap-1.5">
                  <span className="min-w-0 truncate font-medium">{j.label}</span>
                  <Badge variant={(statusColor[j.status] ?? "muted") as never} className="ml-auto shrink-0">
                    {t(`jobStatus.${j.status}`)}
                  </Badge>
                </span>
                <code className="w-full truncate text-[10px] text-muted-foreground">{j.cmdPreview}</code>
                {(j.status === "queued" || j.status === "running") && (
                  <span className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-5 px-1.5 text-[10px]"
                      onClick={(e) => {
                        e.stopPropagation();
                        wsClient.send({ type: "cancel", jobId: j.id });
                      }}
                    >
                      <X className="size-3" /> {t("common.cancel")}
                    </Button>
                  </span>
                )}
                {(j.status === "failed" || j.status === "cancelled") && (
                  <span className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-5 px-1.5 text-[10px]"
                      onClick={(e) => {
                        e.stopPropagation();
                        wsClient.send({ type: "retry", jobId: j.id });
                      }}
                    >
                      <RotateCw className="size-3" /> {t("common.retry")}
                    </Button>
                  </span>
                )}
              </button>
            ))}
          </div>
          {/* Terminal */}
          <div className="min-w-0 flex-1 bg-background/40 p-2">
            <Console />
          </div>
        </div>
      )}
    </div>
  );
}

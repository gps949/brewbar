import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, Play, FlaskConical, AlertTriangle, Check } from "lucide-react";
import type { BuiltCommand } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { Dialog } from "./ui/overlay.tsx";
import { Button } from "./ui/button.tsx";
import { Badge, Loading } from "./ui/primitives.tsx";
import { useCommandStore } from "@/store/commandStore.ts";
import { useSubmitJob } from "@/lib/useJobs.ts";
import { useT } from "@/i18n/index.ts";

/** Global confirmation dialog: previews the EXACT brew command before running,
 *  with copy, dry-run, and destructive warnings (differentiator #2). */
export function CommandPreview() {
  const t = useT();
  const pending = useCommandStore((s) => s.pending);
  const close = useCommandStore((s) => s.close);
  const submit = useSubmitJob();
  const [copied, setCopied] = useState(false);

  const { data: built, isLoading } = useQuery<BuiltCommand>({
    queryKey: ["preview", pending?.request],
    queryFn: () => api.preview(pending!.request),
    enabled: !!pending,
    staleTime: Infinity,
  });

  useEffect(() => setCopied(false), [pending]);

  if (!pending) return null;

  const run = async (dryRun: boolean) => {
    await submit(pending.request, { label: pending.label, dryRun });
    close();
  };

  return (
    <Dialog
      open={!!pending}
      onClose={close}
      title={
        <span className="flex items-center gap-2">
          {pending.label}
          {built?.destructive && <Badge variant="danger">{t("cmd.destructive")}</Badge>}
          {built?.needsPty && <Badge variant="info">{t("cmd.interactive")}</Badge>}
        </span>
      }
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            {t("common.cancel")}
          </Button>
          {built?.dryRunnable && (
            <Button variant="outline" onClick={() => run(true)}>
              <FlaskConical /> {t("common.dryRun")}
            </Button>
          )}
          <Button variant={built?.destructive ? "destructive" : "default"} onClick={() => run(false)} disabled={isLoading}>
            <Play /> {t("common.run")}
          </Button>
        </>
      }
    >
      {isLoading || !built ? (
        <Loading />
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("cmd.willRun")}</p>
          <div className="group relative">
            <pre className="overflow-x-auto rounded-md bg-muted p-3 pr-10 font-mono text-sm">
              <code>{built.preview}</code>
            </pre>
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1"
              onClick={() => {
                void navigator.clipboard.writeText(built.preview);
                setCopied(true);
              }}
              aria-label={t("common.copy")}
            >
              {copied ? <Check className="text-success" /> : <Copy />}
            </Button>
          </div>
          {built.destructive && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{t("cmd.destructiveWarning")}</span>
            </div>
          )}
          {built.needsPty && (
            <p className="text-xs text-muted-foreground">
              {t("cmd.ptyHint")}
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, ArrowUpCircle, Trash2, Pin, PinOff, Network } from "lucide-react";
import { api } from "@/lib/api.ts";
import { Drawer, Dialog } from "./ui/overlay.tsx";
import { DependencyGraph } from "./DependencyGraph.tsx";
import { Button } from "./ui/button.tsx";
import { Badge, Loading } from "./ui/primitives.tsx";
import { useCommandStore } from "@/store/commandStore.ts";
import { packageAction } from "@/lib/request.ts";
import { formatRelativeTime, formatBytes } from "@/lib/utils.ts";
import { useT } from "@/i18n/index.ts";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  if (children == null || children === "") return null;
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

export function PackageDetailDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const t = useT();
  const openCmd = useCommandStore((s) => s.open);
  const [graphOpen, setGraphOpen] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["packages", id],
    queryFn: () => api.packageDetail(id!),
    enabled: !!id,
  });

  return (
    <>
    <Drawer open={!!id} onClose={onClose} title={data?.displayName ?? id ?? ""}>
      {isLoading || !data ? (
        <Loading />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={data.kind === "cask" ? "info" : "secondary"}>{data.kind}</Badge>
            {data.outdated && <Badge variant="warning">{t("common.outdated")}</Badge>}
            {data.pinned && <Badge variant="muted">{t("common.pinned")}</Badge>}
            {data.deprecated && <Badge variant="danger">{t("common.deprecated")}</Badge>}
            {data.isDependencyOnly && <Badge variant="muted">{t("common.dependency")}</Badge>}
          </div>

          {data.desc && <p className="text-sm">{data.desc}</p>}

          <div className="flex flex-wrap gap-2">
            {data.outdated && (
              <Button size="sm" onClick={() => openCmd(packageAction(data, "upgrade"), `${t("common.upgrade")} ${data.displayName}`)}>
                <ArrowUpCircle /> {t("common.upgrade")}
              </Button>
            )}
            {data.kind === "formula" &&
              (data.pinned ? (
                <Button size="sm" variant="outline" onClick={() => openCmd({ type: "unpin", name: data.id }, `${t("common.unpin")} ${data.id}`)}>
                  <PinOff /> {t("common.unpin")}
                </Button>
              ) : (
                <Button size="sm" variant="outline" onClick={() => openCmd({ type: "pin", name: data.id }, `${t("common.pin")} ${data.id}`)}>
                  <Pin /> {t("common.pin")}
                </Button>
              ))}
            <Button size="sm" variant="destructive" onClick={() => openCmd(packageAction(data, "uninstall"), `${t("common.uninstall")} ${data.displayName}`)}>
              <Trash2 /> {t("common.uninstall")}
            </Button>
            {data.kind === "formula" && (
              <Button size="sm" variant="outline" onClick={() => setGraphOpen(true)}>
                <Network /> {t("drawer.graph")}
              </Button>
            )}
          </div>

          <dl className="rounded-md border p-3">
            <Field label={t("drawer.installed")}>{data.installedVersion ?? "—"}</Field>
            <Field label={t("drawer.latest")}>{data.latestVersion ?? "—"}</Field>
            <Field label={t("drawer.size")}>{data.sizeBytes != null ? formatBytes(data.sizeBytes) : null}</Field>
            <Field label={t("drawer.tap")}>{data.tap}</Field>
            <Field label={t("drawer.installedOn")}>{formatRelativeTime(data.installTime)}</Field>
            <Field label={t("drawer.homepage")}>
              {data.homepage && (
                <a className="inline-flex min-w-0 max-w-full items-center gap-1 text-primary hover:underline" href={data.homepage} target="_blank" rel="noreferrer">
                  <span className="truncate">{data.homepage.replace(/^https?:\/\//, "")}</span> <ExternalLink className="size-3 shrink-0" />
                </a>
              )}
            </Field>
          </dl>

          {data.caveats && (
            <div className="rounded-md border border-warning/40 bg-warning/10 p-3">
              <div className="mb-1 text-xs font-semibold text-warning">{t("drawer.caveats")}</div>
              <pre className="whitespace-pre-wrap break-words font-mono text-xs">{data.caveats}</pre>
            </div>
          )}

          {data.usedBy.length > 0 && (
            <div>
              <div className="mb-1 text-xs font-semibold text-muted-foreground">{t("drawer.requiredBy")}</div>
              <div className="flex flex-wrap gap-1">
                {data.usedBy.map((u) => (
                  <Badge key={u} variant="outline">{u}</Badge>
                ))}
              </div>
            </div>
          )}

          {data.depsTree && (
            <div>
              <div className="mb-1 text-xs font-semibold text-muted-foreground">{t("drawer.dependencies")}</div>
              <pre className="max-h-48 overflow-auto rounded-md bg-muted p-2 font-mono text-xs">{data.depsTree}</pre>
            </div>
          )}
        </div>
      )}
    </Drawer>

      <Dialog
        open={graphOpen}
        onClose={() => setGraphOpen(false)}
        title={`${t("drawer.dependencyGraph")} — ${data?.displayName ?? id}`}
        panelClassName="max-w-3xl"
      >
        <div className="h-[60vh]">{id && <DependencyGraph rootId={id} />}</div>
      </Dialog>
    </>
  );
}

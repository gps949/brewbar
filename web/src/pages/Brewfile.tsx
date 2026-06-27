import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Upload, ListChecks, GitCompare, Check, Plus, Minus } from "lucide-react";
import type { BrewfileItem } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { PageHeader } from "./_shared.tsx";
import { Card, CardContent, CardHeader, CardTitle, Input, Badge, Spinner, EmptyState } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useCommandStore } from "@/store/commandStore.ts";
import { useT } from "@/i18n/index.ts";

export function Brewfile() {
  const t = useT();
  const openCmd = useCommandStore((s) => s.open);
  const [file, setFile] = useState("Brewfile");
  const [diffFile, setDiffFile] = useState<string | null>(null);

  const { data: diff, isFetching, error } = useQuery({
    queryKey: ["brewfile-diff", diffFile],
    queryFn: () => api.brewfileDiff(diffFile!),
    enabled: !!diffFile,
    retry: false,
  });

  const installMissing = (item: BrewfileItem) => {
    if (item.kind === "tap") openCmd({ type: "tap", repo: item.id }, `${t("cmd.tap")} ${item.id}`);
    else openCmd({ type: "install", kind: item.kind, ids: [item.id] }, `${t("common.install")} ${item.id}`);
  };

  return (
    <div>
      <PageHeader title={t("nav.brewfile")} subtitle={t("brewfile.subtitle")} />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>{t("brewfile.path")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input value={file} onChange={(e) => setFile(e.target.value)} className="font-mono" placeholder="path/to/Brewfile" />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => openCmd({ type: "brewfile", action: "dump", file }, t("cmd.exportBrewfile"))}>
              <Download /> {t("brewfile.export")}
            </Button>
            <Button variant="outline" onClick={() => openCmd({ type: "brewfile", action: "install", file }, t("cmd.installFromBrewfile"))}>
              <Upload /> {t("brewfile.import")}
            </Button>
            <Button variant="ghost" onClick={() => openCmd({ type: "brewfile", action: "check", file }, t("cmd.checkBrewfile"))}>
              <ListChecks /> {t("brewfile.check")}
            </Button>
            <Button variant="secondary" onClick={() => setDiffFile(file)}>
              <GitCompare /> {t("brewfile.diffVsCurrent")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {diffFile && (
        <Card className="mt-4 max-w-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GitCompare className="size-4" /> {t("brewfile.diff")} — {diffFile}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isFetching ? (
              <Spinner />
            ) : error ? (
              <EmptyState title={t("brewfile.cantRead")} hint={t("brewfile.cantReadHint")} />
            ) : diff?.inSync ? (
              <EmptyState icon={<Check className="size-7 text-success" />} title={t("brewfile.inSync")} hint={t("brewfile.inSyncHint")} />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-success">
                    <Plus className="size-4" /> {t("brewfile.missing")} ({diff?.missing.length ?? 0})
                    <span className="font-normal text-muted-foreground">{t("brewfile.missingDesc")}</span>
                  </div>
                  <div className="space-y-1">
                    {diff?.missing.map((it) => (
                      <div key={`${it.kind}:${it.id}`} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
                        <Badge variant="muted" className="shrink-0">{it.kind}</Badge>
                        <span className="min-w-0 flex-1 truncate font-mono text-xs">{it.id}</span>
                        <Button size="sm" variant="ghost" className="px-2 text-xs" onClick={() => installMissing(it)}>
                          {t("brewfile.install")}
                        </Button>
                      </div>
                    ))}
                    {diff?.missing.length === 0 && <p className="text-xs text-muted-foreground">{t("brewfile.none")}</p>}
                  </div>
                </div>
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-warning">
                    <Minus className="size-4" /> {t("brewfile.extra")} ({diff?.extra.length ?? 0})
                    <span className="font-normal text-muted-foreground">{t("brewfile.extraDesc")}</span>
                  </div>
                  <div className="space-y-1">
                    {diff?.extra.map((it) => (
                      <div key={`${it.kind}:${it.id}`} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
                        <Badge variant="muted" className="shrink-0">{it.kind}</Badge>
                        <span className="min-w-0 flex-1 truncate font-mono text-xs">{it.id}</span>
                      </div>
                    ))}
                    {diff?.extra.length === 0 && <p className="text-xs text-muted-foreground">{t("brewfile.none")}</p>}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

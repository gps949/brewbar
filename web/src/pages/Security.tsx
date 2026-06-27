import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, ShieldAlert, ExternalLink, ArrowUpCircle } from "lucide-react";
import type { CveVuln, NonBrewProvider } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { PageHeader } from "./_shared.tsx";
import { ProviderSwitcher, useProviders } from "@/components/ProviderSwitcher.tsx";
import { Card, CardContent, Badge, Spinner, EmptyState } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useUiStore } from "@/store/uiStore.ts";
import { useCommandStore } from "@/store/commandStore.ts";
import { useT, useProviderText } from "@/i18n/index.ts";

const sevVariant: Record<CveVuln["severity"], "danger" | "warning" | "info" | "muted"> = {
  critical: "danger",
  high: "danger",
  medium: "warning",
  low: "info",
  unknown: "muted",
};

export function Security() {
  const t = useT();
  const pt = useProviderText();
  const provider = useUiStore((s) => s.provider);
  const openCmd = useCommandStore((s) => s.open);
  const { data: providers } = useProviders();
  const meta = providers?.find((p) => p.id === provider);
  const scannable = !!meta?.osvEcosystem;
  const [scan, setScan] = useState(false);

  const { data, isFetching } = useQuery({
    queryKey: ["cve", provider],
    queryFn: () => api.cve(provider),
    enabled: scan && scannable,
  });

  return (
    <div>
      <PageHeader title={t("nav.security")} subtitle={t("security.subtitle")} />
      <div className="mb-4 max-w-md">
        <ProviderSwitcher />
      </div>

      {!scannable ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            {t("security.notAvailableA")}<b>{pt.label(provider, meta?.label ?? provider)}</b>{t("security.notAvailableB")}
          </CardContent>
        </Card>
      ) : !scan ? (
        <Button onClick={() => setScan(true)}>
          <ShieldCheck /> {t("security.scanA")} {provider} {t("security.scanB")}
        </Button>
      ) : isFetching ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> {t("security.queryingPrefix")} {pt.label(provider, meta?.label ?? provider)}…
        </div>
      ) : data?.error ? (
        <EmptyState title={t("security.scanFailed")} hint={data.error} />
      ) : !data || data.findings.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="size-8 text-success" />}
          title={t("security.noVulns")}
          hint={`${t("security.scannedA")} ${data?.scannedCount ?? 0} ${provider} ${t("security.scannedB")}`}
        />
      ) : (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm text-destructive">
            <ShieldAlert className="size-4" />
            {data.findings.length} {t("security.summaryOf")} {data.scannedCount} {t("security.summaryTail")}
          </p>
          {data.findings.map((f) => (
            <Card key={f.packageId}>
              <CardContent className="p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className="min-w-0 truncate font-medium">{f.packageId}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{f.installed}</span>
                  {f.vulns.some((v) => v.fixed) && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="ml-auto shrink-0"
                      onClick={() => openCmd({ provider: provider as NonBrewProvider, action: "upgrade", ids: [f.packageId] }, `${t("common.upgrade")} ${f.packageId}`)}
                    >
                      <ArrowUpCircle /> {t("common.upgrade")}
                    </Button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {f.vulns.map((v) => (
                    <div key={v.id} className="flex items-start gap-2 text-sm">
                      <Badge variant={sevVariant[v.severity]} className="mt-0.5 shrink-0 capitalize">
                        {v.severity}
                      </Badge>
                      <div className="min-w-0">
                        <a href={v.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline">
                          {v.id} <ExternalLink className="size-3" />
                        </a>
                        <p className="text-muted-foreground">{v.summary}</p>
                        {v.fixed && <p className="text-xs text-success">{t("security.fixedIn")} {v.fixed}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

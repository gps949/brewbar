import { useQuery } from "@tanstack/react-query";
import { ExternalLink, ArrowUpCircle, Trash2 } from "lucide-react";
import type { NonBrewProvider, ProviderId } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { Drawer } from "./ui/overlay.tsx";
import { Button } from "./ui/button.tsx";
import { Badge, Loading } from "./ui/primitives.tsx";
import { useCommandStore } from "@/store/commandStore.ts";
import { formatBytes } from "@/lib/utils.ts";
import { useT, useProviderText } from "@/i18n/index.ts";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  if (children == null || children === "") return null;
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Link({ href }: { href: string }) {
  return (
    <a
      className="inline-flex min-w-0 max-w-full items-center gap-1 text-primary hover:underline"
      href={href}
      target="_blank"
      rel="noreferrer"
    >
      <span className="truncate">{href.replace(/^https?:\/\//, "")}</span>
      <ExternalLink className="size-3 shrink-0" />
    </a>
  );
}

/** Detail drawer for non-brew packages (npm/pnpm/bun/pip/gem/cargo/go). */
export function ProviderPackageDrawer({
  provider,
  id,
  fallbackName,
  onClose,
}: {
  provider: ProviderId;
  id: string | null;
  fallbackName?: string;
  onClose: () => void;
}) {
  const t = useT();
  const pt = useProviderText();
  const openCmd = useCommandStore((s) => s.open);
  const { data, isLoading } = useQuery({
    queryKey: ["pm-detail", provider, id],
    queryFn: () => api.pmPackageDetail(provider, id!),
    enabled: !!id,
  });
  const np = provider as NonBrewProvider;
  const outdated = !!data?.latestVersion && data.latestVersion !== data.installedVersion;

  return (
    <Drawer open={!!id} onClose={onClose} title={data?.displayName ?? fallbackName ?? id ?? ""}>
      {isLoading || !data ? (
        <Loading />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary">{pt.label(provider, provider)}</Badge>
            {outdated && <Badge variant="warning">{t("common.outdated")}</Badge>}
          </div>

          {data.description && <p className="text-sm">{data.description}</p>}

          <div className="flex flex-wrap gap-2">
            {outdated && (
              <Button
                size="sm"
                onClick={() => openCmd({ provider: np, action: "upgrade", ids: [data.id] }, `${t("common.upgrade")} ${data.displayName}`)}
              >
                <ArrowUpCircle /> {t("common.upgrade")}
              </Button>
            )}
            <Button
              size="sm"
              variant="destructive"
              onClick={() => openCmd({ provider: np, action: "uninstall", ids: [data.id] }, `${t("common.uninstall")} ${data.displayName}`)}
            >
              <Trash2 /> {t("common.uninstall")}
            </Button>
          </div>

          <dl className="rounded-md border p-3">
            <Field label={t("drawer.installed")}>{data.installedVersion ?? "—"}</Field>
            <Field label={t("drawer.latest")}>{data.latestVersion ?? "—"}</Field>
            <Field label={t("drawer.size")}>{formatBytes(data.sizeBytes)}</Field>
            <Field label={t("drawer.source")}>{data.source}</Field>
            <Field label={t("drawer.homepage")}>{data.homepage && <Link href={data.homepage} />}</Field>
            <Field label={t("drawer.repository")}>{data.repository && <Link href={data.repository} />}</Field>
          </dl>
        </div>
      )}
    </Drawer>
  );
}

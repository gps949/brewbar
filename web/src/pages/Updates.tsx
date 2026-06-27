import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpCircle, RefreshCw } from "lucide-react";
import { queryClient } from "@/app/queryClient.ts";
import type { JobRequest } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { PageHeader } from "./_shared.tsx";
import { ProviderSwitcher, useProviders } from "@/components/ProviderSwitcher.tsx";
import { Loading, EmptyState, Switch, Badge } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useCommandStore } from "@/store/commandStore.ts";
import { useUiStore } from "@/store/uiStore.ts";
import { useT } from "@/i18n/index.ts";

interface Row {
  id: string;
  name: string;
  installed: string;
  latest: string;
  kind?: "formula" | "cask";
  pinned?: boolean;
}

export function Updates() {
  const t = useT();
  const openCmd = useCommandStore((s) => s.open);
  const provider = useUiStore((s) => s.provider);
  const isBrew = provider === "brew";
  const { data: providers } = useProviders();
  const meta = providers?.find((p) => p.id === provider);

  const { data: brewData, isLoading: brewLoading } = useQuery({
    queryKey: ["updates"],
    queryFn: api.updates,
    enabled: isBrew,
  });
  // Non-brew updates are on-demand: read a prior scan from cache (no network),
  // never auto-trigger a registry check on page load.
  const { data: cachedOutdated } = useQuery({
    queryKey: ["pm-outdated-cached", provider],
    queryFn: () => api.pmOutdatedCached(provider),
    enabled: !isBrew,
  });

  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  const [greedy, setGreedy] = useState(false);
  // Seed the local toggle once when settings first load — don't re-clobber the
  // user's choice every time the settings query refetches (e.g. on WS reconnect).
  const greedySeeded = useRef(false);
  useEffect(() => {
    if (settings && !greedySeeded.current) {
      greedySeeded.current = true;
      setGreedy(settings.greedyDefault);
    }
  }, [settings]);

  // On-demand registry update check (non-brew). `scanRows === null` until run.
  const [scanRows, setScanRows] = useState<Row[] | null>(null);
  const [scanState, setScanState] = useState({ scanning: false, done: 0, total: 0 });
  const [scanError, setScanError] = useState<string | null>(null);
  const scanCtrl = useRef<AbortController | null>(null);
  useEffect(() => {
    scanCtrl.current?.abort();
    scanCtrl.current = null; // so late callbacks from the aborted scan are rejected
    setScanRows(null);
    setScanError(null);
    setScanState({ scanning: false, done: 0, total: 0 });
  }, [provider]);
  // Abort any in-flight scan on unmount.
  useEffect(
    () => () => {
      scanCtrl.current?.abort();
      scanCtrl.current = null;
    },
    [],
  );
  // Seed from a prior cached scan (without overwriting a fresh in-session scan).
  useEffect(() => {
    if (!isBrew && cachedOutdated?.cached) {
      setScanRows((prev) => prev ?? cachedOutdated.rows.map((r) => ({ id: r.id, name: r.name, installed: r.installed, latest: r.latest })));
    }
  }, [cachedOutdated, isBrew]);

  const runUpdateScan = async () => {
    scanCtrl.current?.abort();
    const ctrl = new AbortController();
    scanCtrl.current = ctrl;
    const found: Row[] = [];
    setScanRows([]);
    setScanError(null);
    setScanState({ scanning: true, done: 0, total: 0 });
    try {
      const { unknown } = await api.scanUpdates(
        provider,
        (i, total, row) => {
          if (scanCtrl.current !== ctrl || ctrl.signal.aborted) return; // superseded / aborted
          setScanState({ scanning: true, done: i, total });
          if (row.outdated && row.latest) {
            found.push({ id: row.id, name: row.id, installed: row.installed ?? "", latest: row.latest });
            setScanRows([...found]);
          }
        },
        ctrl.signal,
      );
      if (scanCtrl.current === ctrl) {
        if (unknown > 0) {
          setScanError(`${unknown} ${t("updates.someUnreachable")}`);
        } else {
          // Only a complete scan is persisted server-side; refresh the cached
          // query so it survives navigation. (Partial scans aren't cached.)
          queryClient.invalidateQueries({ queryKey: ["pm-outdated-cached", provider] });
        }
      }
    } catch (e) {
      if (scanCtrl.current === ctrl && !ctrl.signal.aborted) {
        setScanError(e instanceof Error ? e.message : String(e));
        setScanRows(null); // fall back to 'not checked', never a false 'up to date'
      }
    } finally {
      if (scanCtrl.current === ctrl) setScanState((s) => ({ ...s, scanning: false }));
    }
  };

  const isLoading = isBrew ? brewLoading : false; // non-brew renders immediately (on-demand)
  const rows: Row[] = isBrew
    ? [
        ...(brewData?.formulae ?? []).map((f) => ({ id: f.name, name: f.name, installed: f.installed_versions.join(", "), latest: f.current_version, kind: "formula" as const, pinned: f.pinned })),
        ...(brewData?.casks ?? []).map((c) => ({ id: c.name, name: c.name, installed: c.installed_versions.join(", "), latest: c.current_version, kind: "cask" as const })),
      ]
    : (scanRows ?? []);
  const scanned = scanRows !== null;

  const upgradeRequest = (row: Row): JobRequest =>
    isBrew
      ? { provider: "brew", spec: { type: "upgrade", kind: row.kind, ids: [row.id] } }
      : { provider, action: "upgrade", ids: [row.id] };

  const canUpgradeAll = isBrew || (meta?.actions.includes("upgrade-all") ?? false);
  const upgradeAll = () =>
    isBrew ? openCmd({ type: "upgrade", greedy }, t("updates.upgradeAll")) : openCmd({ provider, action: "upgrade-all" }, `${provider}: ${t("cmd.upgradeAllLower")}`);

  if (isLoading) return <Loading />;

  return (
    <div>
      <PageHeader
        title={t("nav.updates")}
        subtitle={rows.length > 0 ? `${rows.length} ${t("updates.outdatedSuffix")}` : undefined}
        actions={
          <div className="flex items-center gap-2">
            {!isBrew && (
              <Button variant="outline" onClick={runUpdateScan} disabled={scanState.scanning}>
                <RefreshCw /> {t("updates.checkUpdates")}
              </Button>
            )}
            {rows.length > 0 && canUpgradeAll && (
              <Button onClick={upgradeAll}>
                <ArrowUpCircle /> {t("updates.upgradeAll")}
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-4 max-w-md">
        <ProviderSwitcher />
      </div>

      {isBrew && (
        <label className="mb-4 flex w-fit items-center gap-2 text-sm text-muted-foreground">
          <Switch checked={greedy} onChange={setGreedy} />
          {t("updates.greedy")}
        </label>
      )}

      {scanState.scanning && (
        <div className="mb-3 space-y-1.5 rounded-md border bg-accent/30 px-3 py-2 text-sm">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {t("updates.checking")} {scanState.done}/{scanState.total || "…"}
            </span>
            <Button size="sm" variant="ghost" className="h-5 px-1.5 text-xs" onClick={() => scanCtrl.current?.abort()}>
              {t("common.cancel")}
            </Button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: scanState.total ? `${Math.round((scanState.done / scanState.total) * 100)}%` : "0%" }}
            />
          </div>
        </div>
      )}

      {scanError && !scanState.scanning && (
        <div className="mb-3 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">
          {scanError}
        </div>
      )}

      {rows.length === 0 ? (
        scanState.scanning ? null : !isBrew && !scanned ? (
          <EmptyState title={t("updates.notChecked")} hint={t("updates.notCheckedHint")} icon={<RefreshCw className="size-6" />} />
        ) : (
          <EmptyState title={t("updates.upToDate")} />
        )
      ) : (
        <div className="divide-y rounded-lg border">
          {rows.map((row) => (
            <div key={`${row.kind ?? provider}:${row.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-accent/30">
              <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
              {row.kind === "cask" && <Badge variant="info">{t("common.cask")}</Badge>}
              {row.pinned && <Badge variant="muted">{t("common.pinned")}</Badge>}
              <span className="ml-auto shrink-0 whitespace-nowrap font-mono text-xs text-muted-foreground">
                {row.installed} <span className="mx-1">→</span> <span className="text-success">{row.latest}</span>
              </span>
              <Button size="sm" variant="outline" disabled={row.pinned} onClick={() => openCmd(upgradeRequest(row), `${t("common.upgrade")} ${row.name}`)}>
                <ArrowUpCircle /> {t("common.upgrade")}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

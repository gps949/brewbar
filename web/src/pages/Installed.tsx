import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, ArrowUpCircle, Trash2, X, HardDrive, ArrowDownWideNarrow } from "lucide-react";
import type { Package } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { queryClient } from "@/app/queryClient.ts";
import { PageHeader } from "./_shared.tsx";
import { ProviderSwitcher } from "@/components/ProviderSwitcher.tsx";
import { Input, Badge, Loading, EmptyState, Select } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { PackageDetailDrawer } from "@/components/PackageDetailDrawer.tsx";
import { ProviderPackageDrawer } from "@/components/ProviderPackageDrawer.tsx";
import { useCommandStore } from "@/store/commandStore.ts";
import { useUiStore } from "@/store/uiStore.ts";
import { packageAction } from "@/lib/request.ts";
import { useT } from "@/i18n/index.ts";
import { cn, formatBytes } from "@/lib/utils.ts";

interface ScanState {
  scanning: boolean;
  done: number;
  total: number;
  totalBytes: number | null;
}

type Filter = "all" | "formula" | "cask" | "outdated" | "dependency";

export function Installed() {
  const t = useT();
  const openCmd = useCommandStore((s) => s.open);
  const provider = useUiStore((s) => s.provider);
  const isBrew = provider === "brew";
  const { data, isLoading } = useQuery({
    queryKey: ["packages", provider],
    queryFn: () => (isBrew ? api.packages() : api.pmPackages(provider)),
  });
  // A prior size scan, if any — lets the page show sizes without re-scanning.
  const { data: cachedSizes } = useQuery({
    queryKey: ["scan-sizes-cached", provider],
    queryFn: () => api.scanSizesCached(provider),
  });
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sizes, setSizes] = useState<Map<string, number | null>>(new Map());
  const [sortBySize, setSortBySize] = useState(false);
  const [scan, setScan] = useState<ScanState>({ scanning: false, done: 0, total: 0, totalBytes: null });
  const [scanError, setScanError] = useState<string | null>(null);
  const scanCtrl = useRef<AbortController | null>(null);
  const sizesRef = useRef<Map<string, number | null>>(new Map());

  // Sizes are per-provider — clear them (and any in-flight scan) when switching.
  useEffect(() => {
    scanCtrl.current?.abort();
    scanCtrl.current = null; // so late callbacks from the aborted scan are rejected
    sizesRef.current = new Map();
    setSizes(new Map());
    setSortBySize(false);
    setScanError(null);
    setScan({ scanning: false, done: 0, total: 0, totalBytes: null });
  }, [provider]);
  // Abort any in-flight scan on unmount.
  useEffect(
    () => () => {
      scanCtrl.current?.abort();
      scanCtrl.current = null;
    },
    [],
  );
  // Seed sizes from a prior cached scan (unless one already ran this session).
  useEffect(() => {
    if (cachedSizes?.cached && sizesRef.current.size === 0 && !scan.scanning) {
      const m = new Map<string, number | null>();
      for (const e of cachedSizes.sizes) m.set(e.id, e.bytes);
      sizesRef.current = m;
      setSizes(new Map(m));
      setScan((s) => ({ ...s, totalBytes: cachedSizes.totalBytes }));
      setSortBySize(true);
    }
  }, [cachedSizes, scan.scanning]);

  const runScan = async () => {
    scanCtrl.current?.abort();
    const ctrl = new AbortController();
    scanCtrl.current = ctrl;
    sizesRef.current = new Map();
    setSizes(new Map());
    setScanError(null);
    setScan({ scanning: true, done: 0, total: data?.length ?? 0, totalBytes: null });
    try {
      const { totalBytes } = await api.scanSizes(
        provider,
        (i, total, id, bytes) => {
          if (scanCtrl.current !== ctrl || ctrl.signal.aborted) return; // superseded / aborted
          sizesRef.current.set(id, bytes);
          if (i % 20 === 0) setSizes(new Map(sizesRef.current)); // batch commits to avoid O(n^2) re-renders
          setScan((s) => ({ ...s, done: i, total }));
        },
        ctrl.signal,
      );
      if (scanCtrl.current !== ctrl) return;
      setSizes(new Map(sizesRef.current));
      setScan((s) => ({ ...s, scanning: false, totalBytes }));
      setSortBySize(true);
      // Refresh the cached-results query so the scan persists across navigation.
      queryClient.invalidateQueries({ queryKey: ["scan-sizes-cached", provider] });
    } catch (e) {
      if (scanCtrl.current === ctrl && !ctrl.signal.aborted) setScanError(e instanceof Error ? e.message : String(e));
    } finally {
      if (scanCtrl.current === ctrl) setScan((s) => ({ ...s, scanning: false }));
    }
  };

  const items = useMemo(() => {
    let list = data ?? [];
    if (filter === "formula" || filter === "cask") list = list.filter((p) => p.kind === filter);
    else if (filter === "outdated") list = list.filter((p) => p.outdated);
    else if (filter === "dependency") list = list.filter((p) => p.isDependencyOnly);
    const query = q.toLowerCase().trim();
    if (query) list = list.filter((p) => p.id.toLowerCase().includes(query) || p.displayName.toLowerCase().includes(query) || (p.desc ?? "").toLowerCase().includes(query));
    const sorted = [...list];
    if (sortBySize) sorted.sort((a, b) => (sizes.get(b.id) ?? -1) - (sizes.get(a.id) ?? -1));
    else sorted.sort((a, b) => a.displayName.localeCompare(b.displayName));
    return sorted;
  }, [data, q, filter, sortBySize, sizes]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const selectedPkgs = (data ?? []).filter((p) => selected.has(p.id));
  const bulkUninstall = () => {
    if (!selectedPkgs.length) return;
    if (isBrew) {
      const f = selectedPkgs.filter((p) => p.kind === "formula").map((p) => p.id);
      const c = selectedPkgs.filter((p) => p.kind === "cask").map((p) => p.id);
      if (f.length) openCmd({ type: "uninstall", kind: "formula", ids: f }, `${t("common.uninstall")} ${f.length} ${t("cmd.formulaeLower")}`);
      else if (c.length) openCmd({ type: "uninstall", kind: "cask", ids: c }, `${t("common.uninstall")} ${c.length} ${t("cmd.casksLower")}`);
    } else {
      openCmd({ provider, action: "uninstall", ids: selectedPkgs.map((p) => p.id) }, `${t("common.uninstall")} ${selectedPkgs.length} ${t("installed.packagesSuffix")}`);
    }
    setSelected(new Set());
  };

  if (isLoading) return <Loading />;

  return (
    <div>
      <PageHeader
        title={t("nav.installed")}
        subtitle={`${data?.length ?? 0} ${t("installed.packagesSuffix")}`}
        actions={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("common.search")} className="w-full sm:w-56 pl-8" />
            </div>
            {isBrew && (
              <Select
                value={filter}
                onChange={(v) => setFilter(v as Filter)}
                options={[
                  { value: "all", label: t("common.all") },
                  { value: "formula", label: t("common.formulae") },
                  { value: "cask", label: t("common.casks") },
                  { value: "outdated", label: t("common.outdated") },
                  { value: "dependency", label: t("common.dependency") },
                ]}
              />
            )}
            <Button variant="outline" onClick={runScan} disabled={scan.scanning || !data?.length}>
              <HardDrive /> {t("installed.scanSizes")}
            </Button>
          </div>
        }
      />

      <div className="mb-4 max-w-md">
        <ProviderSwitcher />
      </div>

      {(scan.scanning || scan.totalBytes != null || scanError) && (
        <div className="mb-3 rounded-md border bg-accent/30 px-3 py-2 text-sm">
          {scanError && !scan.scanning ? (
            <span className="text-destructive">{t("common.error")}: {scanError}</span>
          ) : scan.scanning ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {t("installed.scanning")} {scan.done}/{scan.total || "…"}
                </span>
                <Button size="sm" variant="ghost" className="h-5 px-1.5 text-xs" onClick={() => scanCtrl.current?.abort()}>
                  {t("common.cancel")}
                </Button>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: scan.total ? `${Math.round((scan.done / scan.total) * 100)}%` : "0%" }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-medium">
                {t("installed.totalSize")}: {formatBytes(scan.totalBytes)}
              </span>
              <Button
                size="sm"
                variant={sortBySize ? "default" : "outline"}
                className="h-7"
                onClick={() => setSortBySize((v) => !v)}
              >
                <ArrowDownWideNarrow /> {t("installed.sortBySize")}
              </Button>
            </div>
          )}
        </div>
      )}

      {selected.size > 0 && (
        <div className="mb-3 flex items-center gap-2 rounded-md border bg-accent/40 px-3 py-2 text-sm">
          <span className="font-medium">{selected.size} {t("installed.selected")}</span>
          <Button size="sm" variant="destructive" onClick={bulkUninstall}>
            <Trash2 /> {t("common.uninstall")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            <X /> {t("common.clear")}
          </Button>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState title={t("common.empty")} hint={t("installed.empty")} />
      ) : (
        <div className="divide-y rounded-lg border">
          {items.map((p) => (
            <Row
              key={`${p.provider}:${p.id}`}
              pkg={p}
              selected={selected.has(p.id)}
              onToggle={() => toggle(p.id)}
              onOpen={() => setDetailId(p.id)}
              size={sizes.get(p.id)}
            />
          ))}
        </div>
      )}

      {isBrew ? (
        <PackageDetailDrawer id={detailId} onClose={() => setDetailId(null)} />
      ) : (
        <ProviderPackageDrawer
          provider={provider}
          id={detailId}
          fallbackName={items.find((p) => p.id === detailId)?.displayName}
          onClose={() => setDetailId(null)}
        />
      )}
    </div>
  );
}

function Row({
  pkg,
  selected,
  onToggle,
  onOpen,
  size,
}: {
  pkg: Package;
  selected: boolean;
  onToggle: () => void;
  onOpen?: () => void;
  size?: number | null;
}) {
  const t = useT();
  const openCmd = useCommandStore((s) => s.open);
  return (
    <div className={cn("flex items-center gap-3 px-3 py-2.5 hover:bg-accent/30", selected && "bg-accent/40")}>
      <input type="checkbox" checked={selected} onChange={onToggle} className="size-4 accent-[var(--color-primary)]" aria-label={`select ${pkg.displayName}`} />
      <button className={cn("flex min-w-0 flex-1 items-center gap-2 text-left", !onOpen && "cursor-default")} onClick={onOpen} disabled={!onOpen}>
        <span className="truncate font-medium">{pkg.displayName}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{pkg.installedVersion}</span>
        {pkg.kind === "cask" && <Badge variant="info">{t("common.cask")}</Badge>}
        {pkg.outdated && <Badge variant="warning">{t("common.outdated")}</Badge>}
        {pkg.pinned && <Badge variant="muted">{t("common.pinned")}</Badge>}
        {pkg.deprecated && <Badge variant="danger">{t("common.deprecated")}</Badge>}
        {pkg.isDependencyOnly && <Badge variant="muted">{t("common.depOnly")}</Badge>}
      </button>
      {size !== undefined && (
        <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">{formatBytes(size)}</span>
      )}
      <div className="flex shrink-0 gap-1">
        {pkg.outdated && (
          <Button size="icon" variant="ghost" title={t("common.upgrade")} onClick={() => openCmd(packageAction(pkg, "upgrade"), `${t("common.upgrade")} ${pkg.displayName}`)}>
            <ArrowUpCircle className="size-4" />
          </Button>
        )}
        <Button size="icon" variant="ghost" title={t("common.uninstall")} onClick={() => openCmd(packageAction(pkg, "uninstall"), `${t("common.uninstall")} ${pkg.displayName}`)}>
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

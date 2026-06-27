import type {
  AiAnalysisKind,
  AiConfigPublic,
  AiProtocol,
  BrewfileDiff,
  BuiltCommand,
  CatalogEntry,
  CleanupPreview,
  CveScan,
  DepGraph,
  DiskUsage,
  HistoryRow,
  Job,
  JobRequest,
  OutdatedInfo,
  OutdatedRow,
  Package,
  PackageDetail as ProviderPackageDetail,
  ProviderId,
  ProviderMeta,
  Service,
  SystemInfo,
  Tap,
} from "@brewbar/shared";
import { getToken } from "./token.ts";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${getToken()}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let code: string | undefined;
    try {
      code = ((await res.json()) as { error?: string }).error;
    } catch {
      /* non-json */
    }
    throw new ApiError(res.status, `${path} -> ${res.status}`, code);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export interface PackageDetail extends Package {
  usedBy: string[];
  depsTree: string;
  sizeBytes?: number | null;
}

export interface AppSettings {
  dependentsCheck: boolean;
  analytics: boolean;
  greedyDefault: boolean;
}

export const api = {
  packages: () => req<Package[]>("/packages"),
  packageDetail: (id: string) => req<PackageDetail>(`/packages/${encodeURIComponent(id)}`),
  packageGraph: (id: string) => req<DepGraph>(`/packages/${encodeURIComponent(id)}/graph`),
  updates: () => req<OutdatedInfo>("/updates"),
  services: () => req<Service[]>("/services"),
  taps: () => req<Tap[]>("/taps"),
  discover: (q: string) => req<CatalogEntry[]>(`/discover?q=${encodeURIComponent(q)}`),
  cleanupPreview: () => req<CleanupPreview>("/maintenance/cleanup-preview"),
  disk: () => req<DiskUsage>("/maintenance/disk"),
  brewfileDiff: (file: string) => req<BrewfileDiff>(`/brewfile/diff?file=${encodeURIComponent(file)}`),
  system: () => req<SystemInfo>("/system"),
  settings: () => req<AppSettings>("/settings"),
  saveSettings: (s: Partial<AppSettings>) =>
    req<AppSettings>("/settings", { method: "PUT", body: JSON.stringify(s) }),

  // Multi-provider
  providers: () => req<ProviderMeta[]>("/providers"),
  pmPackages: (p: ProviderId) => req<Package[]>(`/pm/${p}/packages`),
  pmPackageDetail: (p: ProviderId, id: string) =>
    req<ProviderPackageDetail>(`/pm/${p}/package?id=${encodeURIComponent(id)}`),
  /** Prior update-scan result without triggering a network check (cached === never-scanned distinguisher). */
  pmOutdatedCached: (p: ProviderId) => req<{ cached: boolean; rows: OutdatedRow[] }>(`/pm/${p}/outdated?cachedOnly=1`),
  /** Prior size-scan result without recomputing. */
  scanSizesCached: (p: ProviderId) =>
    req<{ cached: boolean; sizes: Array<{ id: string; bytes: number | null }>; totalBytes: number }>(`/scan/sizes/cached?provider=${p}`),
  /** On-demand disk-size scan (SSE). Calls `onProgress` per package; resolves with the total. */
  scanSizes: async (
    p: ProviderId,
    onProgress: (i: number, total: number, id: string, bytes: number | null) => void,
    signal?: AbortSignal,
  ): Promise<{ totalBytes: number }> => {
    const res = await fetch(`/api/scan/sizes?provider=${p}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
      signal,
    });
    if (!res.ok || !res.body) throw new ApiError(res.status, `/scan/sizes -> ${res.status}`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let totalBytes = 0;
    let streamErr: string | null = null;
    const handle = (line: string) => {
      const m = line.match(/^data:\s?(.*)$/);
      if (!m) return;
      try {
        const o = JSON.parse(m[1]!) as {
          i?: number;
          total?: number;
          id?: string;
          bytes?: number | null;
          done?: boolean;
          totalBytes?: number;
          error?: string;
        };
        if (o.error) streamErr = o.error;
        else if (o.done) totalBytes = o.totalBytes ?? 0;
        else if (o.id) onProgress(o.i ?? 0, o.total ?? 0, o.id, o.bytes ?? null);
      } catch {
        /* ignore */
      }
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buf.indexOf("\n")) !== -1) {
        handle(buf.slice(0, idx).replace(/\r$/, ""));
        buf = buf.slice(idx + 1);
      }
    }
    if (buf.trim()) handle(buf.replace(/\r$/, "")); // flush trailing line (no final newline)
    if (streamErr) throw new Error(streamErr);
    return { totalBytes };
  },
  /** On-demand update check (SSE) — queries each package's registry for its latest version. */
  scanUpdates: async (
    p: ProviderId,
    onProgress: (
      i: number,
      total: number,
      row: { id: string; installed: string | null; latest: string | null; outdated: boolean; unknown: boolean },
    ) => void,
    signal?: AbortSignal,
  ): Promise<{ outdated: number; unknown: number }> => {
    const res = await fetch(`/api/scan/updates?provider=${p}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
      signal,
    });
    if (!res.ok || !res.body) throw new ApiError(res.status, `/scan/updates -> ${res.status}`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let outdated = 0;
    let unknown = 0;
    let streamErr: string | null = null;
    const handle = (line: string) => {
      const m = line.match(/^data:\s?(.*)$/);
      if (!m) return;
      try {
        const o = JSON.parse(m[1]!) as {
          i?: number;
          total?: number;
          id?: string;
          installed?: string | null;
          latest?: string | null;
          outdated?: boolean | number;
          unknown?: boolean | number;
          done?: boolean;
          error?: string;
        };
        if (o.error) streamErr = o.error;
        else if (o.done) {
          outdated = typeof o.outdated === "number" ? o.outdated : 0;
          unknown = typeof o.unknown === "number" ? o.unknown : 0;
        } else if (o.id) {
          onProgress(o.i ?? 0, o.total ?? 0, {
            id: o.id,
            installed: o.installed ?? null,
            latest: o.latest ?? null,
            outdated: !!o.outdated,
            unknown: !!o.unknown,
          });
        }
      } catch {
        /* ignore */
      }
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buf.indexOf("\n")) !== -1) {
        handle(buf.slice(0, idx).replace(/\r$/, ""));
        buf = buf.slice(idx + 1);
      }
    }
    if (buf.trim()) handle(buf.replace(/\r$/, "")); // flush trailing line (no final newline)
    if (streamErr) throw new Error(streamErr);
    return { outdated, unknown };
  },
  pmSearch: (p: ProviderId, q: string) => req<CatalogEntry[]>(`/pm/${p}/search?q=${encodeURIComponent(q)}`),
  cve: (p: ProviderId) => req<CveScan>(`/pm/${p}/cve`),

  preview: (request: JobRequest) =>
    req<BuiltCommand>("/command/preview", { method: "POST", body: JSON.stringify({ request }) }),
  submit: (request: JobRequest, opts?: { label?: string; dryRun?: boolean }) =>
    req<{ jobId: string }>("/jobs", {
      method: "POST",
      body: JSON.stringify({ request, ...opts }),
    }),
  jobs: () => req<{ active: Job[]; recent: Job[] }>("/jobs"),
  history: () => req<HistoryRow[]>("/history"),
  cancelJob: (id: string) => req<{ ok: true }>(`/jobs/${id}/cancel`, { method: "POST" }),
  retryJob: (id: string) => req<{ jobId: string }>(`/jobs/${id}/retry`, { method: "POST" }),

  // AI assistant
  aiConfig: () => req<AiConfigPublic>("/ai/config"),
  saveAiConfig: (c: { protocol: AiProtocol; baseURL: string; model: string; apiKey?: string }) =>
    req<AiConfigPublic>("/ai/config", { method: "PUT", body: JSON.stringify(c) }),
  aiTest: () => req<{ ok: boolean; error?: string }>("/ai/test", { method: "POST" }),
  aiAnalyze: (body: { kind: AiAnalysisKind; context: unknown; question?: string }) =>
    req<{ text: string }>("/ai/analyze", { method: "POST", body: JSON.stringify(body) }),
  /** Streaming analysis — invokes `onDelta` for each text chunk as it arrives. */
  aiAnalyzeStream: async (
    body: { kind: AiAnalysisKind; context: unknown; question?: string },
    onDelta: (text: string) => void,
    signal?: AbortSignal,
  ): Promise<void> => {
    const res = await fetch("/api/ai/analyze/stream", {
      method: "POST",
      headers: { Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok || !res.body) {
      let code: string | undefined;
      try {
        code = ((await res.json()) as { error?: string }).error;
      } catch {
        /* non-json */
      }
      throw new ApiError(res.status, `/ai/analyze/stream -> ${res.status}`, code);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let streamErr: string | null = null;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, idx).replace(/\r$/, "");
        buf = buf.slice(idx + 1);
        const m = line.match(/^data:\s?(.*)$/);
        if (!m) continue;
        try {
          const obj = JSON.parse(m[1]!) as { text?: string; done?: boolean; error?: string };
          if (obj.error) streamErr = obj.error;
          else if (obj.text) onDelta(obj.text);
        } catch {
          /* ignore keep-alives */
        }
      }
    }
    if (streamErr) throw new Error(streamErr);
  },
};

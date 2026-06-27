import type { CveFinding, CveVuln, Package } from "@brewbar/shared";

const QUERYBATCH = "https://api.osv.dev/v1/querybatch";
const VULN = "https://api.osv.dev/v1/vulns";
const MAX_DETAIL = 60;

interface OsvBatchResult {
  results: Array<{ vulns?: Array<{ id: string }> }>;
}
interface OsvVuln {
  id: string;
  summary?: string;
  details?: string;
  aliases?: string[];
  severity?: Array<{ type: string; score: string }>;
  database_specific?: { severity?: string };
  affected?: Array<{ ranges?: Array<{ events?: Array<{ fixed?: string }> }> }>;
}

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** Map a CVSS v3 base score (parsed from a vector) or a label to a severity. */
function severityFrom(v: OsvVuln): CveVuln["severity"] {
  const label = v.database_specific?.severity?.toLowerCase();
  if (label === "critical" || label === "high" || label === "medium" || label === "low") return label;
  const cvss = v.severity?.find((s) => s.type.startsWith("CVSS"))?.score ?? "";
  const m = cvss.match(/\/([0-9.]+)$/) ?? cvss.match(/^([0-9.]+)$/);
  const score = m ? parseFloat(m[1]!) : NaN;
  if (!Number.isNaN(score)) {
    if (score >= 9) return "critical";
    if (score >= 7) return "high";
    if (score >= 4) return "medium";
    return "low";
  }
  return "unknown";
}

function firstFixed(v: OsvVuln): string | null {
  for (const a of v.affected ?? []) {
    for (const r of a.ranges ?? []) {
      for (const e of r.events ?? []) {
        if (e.fixed) return e.fixed;
      }
    }
  }
  return null;
}

function toVuln(v: OsvVuln): CveVuln {
  const cve = v.aliases?.find((a) => a.startsWith("CVE-"));
  const id = cve ?? v.id;
  return {
    id,
    aliases: v.aliases ?? [],
    summary: v.summary ?? v.details?.slice(0, 200) ?? id,
    severity: severityFrom(v),
    fixed: firstFixed(v),
    url: `https://osv.dev/vulnerability/${v.id}`,
  };
}

/** Scan installed packages against OSV.dev for known vulnerabilities. */
export async function osvScan(
  ecosystem: string,
  packages: Package[],
  fetchFn: FetchFn = fetch,
): Promise<CveFinding[]> {
  const scannable = packages.filter((p) => p.installedVersion);
  if (!scannable.length) return [];

  const body = {
    queries: scannable.map((p) => ({ package: { name: p.id, ecosystem }, version: p.installedVersion! })),
  };
  const res = await fetchFn(QUERYBATCH, { method: "POST", body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`OSV querybatch ${res.status}`);
  const batch = (await res.json()) as OsvBatchResult;

  // Collect unique vuln ids across affected packages.
  const idsByPkg = new Map<number, string[]>();
  const allIds = new Set<string>();
  batch.results.forEach((r, i) => {
    const ids = (r.vulns ?? []).map((v) => v.id);
    if (ids.length) {
      idsByPkg.set(i, ids);
      for (const id of ids) allIds.add(id);
    }
  });
  if (!allIds.size) return [];

  // Fetch details for severity/summary (bounded).
  const details = new Map<string, CveVuln>();
  const toFetch = [...allIds].slice(0, MAX_DETAIL);
  await Promise.all(
    toFetch.map(async (id) => {
      try {
        const r = await fetchFn(`${VULN}/${id}`);
        if (r.ok) details.set(id, toVuln((await r.json()) as OsvVuln));
      } catch {
        /* ignore individual failures */
      }
    }),
  );

  const findings: CveFinding[] = [];
  for (const [i, ids] of idsByPkg) {
    const p = scannable[i]!;
    const vulns = ids.map((id) => details.get(id) ?? { id, aliases: [], summary: id, severity: "unknown" as const, fixed: null, url: `https://osv.dev/vulnerability/${id}` });
    findings.push({ packageId: p.id, installed: p.installedVersion!, vulns });
  }
  // Sort: most/most-severe first.
  const rank = { critical: 4, high: 3, medium: 2, low: 1, unknown: 0 };
  findings.sort((a, b) => Math.max(...b.vulns.map((v) => rank[v.severity])) - Math.max(...a.vulns.map((v) => rank[v.severity])));
  return findings;
}

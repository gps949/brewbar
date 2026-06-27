import { describe, expect, test } from "bun:test";
import { osvScan, type FetchFn } from "../src/providers/osv.ts";
import { pkg } from "../src/providers/types.ts";

function jsonResponse(data: unknown): Response {
  return new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });
}

describe("osvScan", () => {
  test("maps batch results + vuln details into findings", async () => {
    const fetchFn: FetchFn = async (url) => {
      if (url.includes("querybatch")) {
        return jsonResponse({ results: [{ vulns: [{ id: "GHSA-xxxx" }] }, {}] });
      }
      // vuln detail
      return jsonResponse({
        id: "GHSA-xxxx",
        summary: "Prototype pollution",
        aliases: ["CVE-2024-1234"],
        database_specific: { severity: "HIGH" },
        affected: [{ ranges: [{ events: [{ fixed: "2.0.1" }] }] }],
      });
    };
    const pkgs = [pkg("npm", "lodash", "2.0.0", null), pkg("npm", "safe-pkg", "1.0.0", null)];
    const findings = await osvScan("npm", pkgs, fetchFn);

    expect(findings).toHaveLength(1);
    expect(findings[0]!.packageId).toBe("lodash");
    expect(findings[0]!.vulns[0]).toMatchObject({
      id: "CVE-2024-1234", // prefers CVE alias
      severity: "high",
      fixed: "2.0.1",
    });
  });

  test("returns [] when nothing is affected", async () => {
    const fetchFn: FetchFn = async () => jsonResponse({ results: [{}, {}] });
    const findings = await osvScan("npm", [pkg("npm", "a", "1.0.0", null)], fetchFn);
    expect(findings).toEqual([]);
  });

  test("derives severity from CVSS score when no label", async () => {
    const fetchFn: FetchFn = async (url) =>
      url.includes("querybatch")
        ? jsonResponse({ results: [{ vulns: [{ id: "OSV-1" }] }] })
        : jsonResponse({ id: "OSV-1", severity: [{ type: "CVSS_V3", score: "CVSS:3.1/AV:N/.../9.8" }] });
    const findings = await osvScan("PyPI", [pkg("pip", "x", "1.0", null)], fetchFn);
    expect(findings[0]!.vulns[0]!.severity).toBe("critical");
  });
});

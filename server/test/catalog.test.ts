import { describe, expect, test } from "bun:test";
import { buildCatalogIndex, scoreEntry, searchCatalog, CatalogService } from "../src/brew/catalog.ts";

const FORMULAE = [
  { name: "fd", desc: "fast find", homepage: "h", versions: { stable: "10.2.0" } },
  { name: "ffmpeg", desc: "media toolkit with find-like utils", homepage: "h", versions: { stable: "7" } },
  { name: "wget", desc: "internet file retriever", homepage: "h", versions: { stable: "1.24" } },
];
const CASKS = [
  { token: "firefox", name: ["Firefox"], desc: "web browser", homepage: "h", version: "120" },
];

describe("catalog", () => {
  test("buildCatalogIndex flags installed", () => {
    const idx = buildCatalogIndex(FORMULAE, CASKS, new Set(["fd"]));
    expect(idx).toHaveLength(4);
    expect(idx.find((e) => e.id === "fd")!.installed).toBe(true);
    expect(idx.find((e) => e.id === "firefox")!.kind).toBe("cask");
  });

  test("scoreEntry ranks exact > prefix > substring > desc", () => {
    const idx = buildCatalogIndex(FORMULAE, CASKS);
    const fd = idx.find((e) => e.id === "fd")!;
    const ffmpeg = idx.find((e) => e.id === "ffmpeg")!;
    expect(scoreEntry(fd, "fd")).toBe(100);
    expect(scoreEntry(ffmpeg, "ff")).toBe(80); // prefix of id
    expect(scoreEntry(ffmpeg, "find")).toBe(20); // desc only
  });

  test("searchCatalog returns best matches first", () => {
    const idx = buildCatalogIndex(FORMULAE, CASKS);
    const results = searchCatalog(idx, "f");
    expect(results[0]!.id).toBe("fd"); // shortest/prefix wins ordering
    expect(results.every((r) => scoreEntry(r, "f") > 0)).toBe(true);
  });

  test("CatalogService caches fetch and refreshes installed flags", async () => {
    let fetches = 0;
    const fetchJson = async (url: string) => {
      fetches++;
      return url.includes("formula") ? FORMULAE : CASKS;
    };
    const svc = new CatalogService(fetchJson);
    await svc.load(new Set());
    const second = await svc.load(new Set(["fd"]));
    expect(fetches).toBe(2); // two endpoints, one load
    expect(second.find((e) => e.id === "fd")!.installed).toBe(true);
  });
});

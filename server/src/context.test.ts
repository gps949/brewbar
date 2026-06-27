import { describe, expect, test } from "bun:test";
import { expandServerKeys } from "./context.ts";

describe("expandServerKeys", () => {
  test("a non-brew provider job clears its namespaced caches", () => {
    const keys = expandServerKeys(["npm"]);
    expect(keys).toContain("npm"); // original token preserved (client mapping)
    expect(keys).toContain("pm:npm:packages");
    expect(keys).toContain("pm:npm:outdated");
    expect(keys).toContain("scan:sizes:npm");
  });

  test("a brew install clears disk + brew size caches too", () => {
    const keys = expandServerKeys(["installed", "outdated"]);
    expect(keys).toContain("installed");
    expect(keys).toContain("outdated");
    expect(keys).toContain("disk");
    expect(keys).toContain("scan:sizes:brew");
  });

  test("unrelated tokens pass through untouched", () => {
    expect(expandServerKeys(["taps", "catalog"]).sort()).toEqual(["catalog", "taps"]);
  });

  test("every non-brew provider is recognized", () => {
    for (const p of ["pnpm", "bun", "pip", "gem", "cargo", "go"]) {
      expect(expandServerKeys([p])).toContain(`pm:${p}:outdated`);
    }
  });
});

import { describe, expect, test } from "bun:test";
import { isOutdated } from "./version.ts";

describe("isOutdated", () => {
  test("equal versions are not outdated", () => {
    expect(isOutdated("6.0.3", "6.0.3")).toBe(false);
    expect(isOutdated("1.2", "1.2.0")).toBe(false); // zero-padded equal
  });

  test("genuinely newer latest is outdated (numeric, not lexical)", () => {
    expect(isOutdated("0.6.1", "0.7.0")).toBe(true);
    expect(isOutdated("v0.21.1", "v0.22.0")).toBe(true); // leading v tolerated
    expect(isOutdated("1.2.0", "1.10.0")).toBe(true); // 10 > 2, not "1" < "2"
  });

  test("does not flag when installed is newer (no false 'outdated')", () => {
    expect(isOutdated("0.7.0", "0.6.1")).toBe(false);
    expect(isOutdated("2.0.0-beta", "1.9.0")).toBe(false); // prerelease install ahead of stable latest
  });

  test("prerelease handling at equal release", () => {
    expect(isOutdated("1.0.0-rc1", "1.0.0")).toBe(true); // stable supersedes prerelease
    expect(isOutdated("1.0.0", "1.0.0-rc1")).toBe(false); // never 'downgrade' to a prerelease
  });

  test("uncomparable versions (go pseudo-version / devel) are never flagged", () => {
    expect(isOutdated("v0.0.0-20231001000000-abcdef123456", "v0.21.1")).toBe(false);
    expect(isOutdated("(devel)", "v1.0.0")).toBe(false);
  });

  test("null / unparseable inputs are safe", () => {
    expect(isOutdated(null, "1.2.3")).toBe(false);
    expect(isOutdated("1.2.3", null)).toBe(false);
    expect(isOutdated("main", "stable")).toBe(false);
  });
});

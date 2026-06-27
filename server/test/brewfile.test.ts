import { describe, expect, test } from "bun:test";
import { parseBrewfile, diffBrewfile } from "../src/brewfile/service.ts";
import type { Package, Tap } from "@brewbar/shared";

const BREWFILE = `
tap "henrygd/beszel"
brew "fd"
brew "homebrew/core/wget"
cask "rectangle"
mas "Xcode", id: 497799835
`;

function formula(id: string, onRequest: boolean): Package {
  return { id, provider: "brew", kind: "formula", displayName: id, tap: "homebrew/core", desc: null, homepage: "", installedVersion: "1", latestVersion: "1", outdated: false, pinned: false, deprecated: false, disabled: false, installedOnRequest: onRequest, isDependencyOnly: !onRequest, installTime: null, caveats: null };
}
function cask(id: string): Package {
  return { ...formula(id, true), kind: "cask" };
}

describe("parseBrewfile", () => {
  test("parses brew/cask/tap, strips tap prefix from formula", () => {
    const p = parseBrewfile(BREWFILE);
    expect([...p.formulae].sort()).toEqual(["fd", "wget"]);
    expect([...p.casks]).toEqual(["rectangle"]);
    expect([...p.taps]).toEqual(["henrygd/beszel"]);
  });
});

describe("diffBrewfile", () => {
  test("computes missing and extra", () => {
    const parsed = parseBrewfile(BREWFILE);
    const packages = [formula("fd", true), cask("rectangle"), formula("gh", true), formula("dep", false)];
    const taps: Tap[] = [{ owner: "homebrew", repo: "core", name: "homebrew/core" }];
    const { missing, extra } = diffBrewfile(parsed, packages, taps);

    // wget + henrygd/beszel tap are in Brewfile but not installed
    expect(missing).toContainEqual({ id: "wget", kind: "formula" });
    expect(missing).toContainEqual({ id: "henrygd/beszel", kind: "tap" });
    // gh is installed intentionally but not in Brewfile
    expect(extra).toContainEqual({ id: "gh", kind: "formula" });
    // dep (dependency-only) is not flagged as extra
    expect(extra.find((e) => e.id === "dep")).toBeUndefined();
    // homebrew/core tap not flagged
    expect(extra.find((e) => e.id === "homebrew/core")).toBeUndefined();
  });
});

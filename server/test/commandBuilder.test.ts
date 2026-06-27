import { describe, expect, test } from "bun:test";
import { buildCommand, withDryRun } from "../src/jobs/commandBuilder.ts";

describe("buildCommand", () => {
  test("install formula", () => {
    const c = buildCommand({ type: "install", kind: "formula", ids: ["fd"] });
    expect(c.argv).toEqual(["install", "--formula", "--no-ask", "fd"]);
    expect(c.preview).toBe("brew install --formula --no-ask fd");
    expect(c.needsPty).toBe(false);
    expect(c.dryRunnable).toBe(true);
  });

  test("install cask needs PTY", () => {
    const c = buildCommand({ type: "install", kind: "cask", ids: ["rectangle"] });
    expect(c.argv).toEqual(["install", "--cask", "--no-ask", "rectangle"]);
    expect(c.needsPty).toBe(true);
  });

  test("uninstall cask with zap is destructive", () => {
    const c = buildCommand({ type: "uninstall", kind: "cask", ids: ["rectangle"], zap: true });
    expect(c.argv).toEqual(["uninstall", "--cask", "--zap", "rectangle"]);
    expect(c.destructive).toBe(true);
  });

  test("upgrade all with greedy", () => {
    const c = buildCommand({ type: "upgrade", greedy: true });
    expect(c.argv).toEqual(["upgrade", "--no-ask", "--greedy"]);
  });

  test("upgrade selected formulae", () => {
    const c = buildCommand({ type: "upgrade", kind: "formula", ids: ["node", "fd"] });
    expect(c.argv).toEqual(["upgrade", "--formula", "--no-ask", "node", "fd"]);
  });

  test("cleanup variants", () => {
    expect(buildCommand({ type: "cleanup" }).argv).toEqual(["cleanup"]);
    expect(buildCommand({ type: "cleanup", variant: "prune-all" }).argv).toEqual(["cleanup", "--prune=all"]);
    expect(buildCommand({ type: "cleanup", variant: "prune-all" }).destructive).toBe(true);
    expect(buildCommand({ type: "cleanup", variant: "scrub" }).argv).toEqual(["cleanup", "-s"]);
  });

  test("services boot requires sudo+pty", () => {
    const c = buildCommand({ type: "service", action: "start", name: "php", boot: true });
    expect(c.argv).toEqual(["services", "start", "php"]);
    expect(c.sudo).toBe(true);
    expect(c.needsPty).toBe(true);
  });

  test("brewfile dump and install", () => {
    expect(buildCommand({ type: "brewfile", action: "dump", file: "/x/Brewfile" }).argv).toEqual([
      "bundle",
      "dump",
      "--file=/x/Brewfile",
      "--force",
      "--describe",
    ]);
    const imp = buildCommand({ type: "brewfile", action: "install", file: "/x/Brewfile", cleanup: true });
    expect(imp.argv).toEqual(["bundle", "install", "--file=/x/Brewfile", "--cleanup"]);
    expect(imp.destructive).toBe(true);
  });

  test("tap / untap / pin / doctor", () => {
    expect(buildCommand({ type: "tap", repo: "henrygd/beszel" }).argv).toEqual(["tap", "henrygd/beszel"]);
    expect(buildCommand({ type: "untap", repo: "henrygd/beszel" }).destructive).toBe(true);
    expect(buildCommand({ type: "pin", name: "node" }).argv).toEqual(["pin", "node"]);
    expect(buildCommand({ type: "doctor" }).argv).toEqual(["doctor"]);
  });

  test("withDryRun injects --dry-run for dryRunnable commands only", () => {
    const install = buildCommand({ type: "install", kind: "formula", ids: ["fd"] });
    expect(withDryRun(install).argv).toEqual(["install", "--dry-run", "--formula", "--no-ask", "fd"]);
    const pin = buildCommand({ type: "pin", name: "node" });
    expect(withDryRun(pin).argv).toEqual(["pin", "node"]); // unchanged
  });

  test("preview always equals brew + argv (preview==execution invariant)", () => {
    for (const c of [
      buildCommand({ type: "install", kind: "cask", ids: ["a", "b"] }),
      buildCommand({ type: "upgrade", greedy: true }),
      buildCommand({ type: "autoremove" }),
    ]) {
      expect(c.preview).toBe(`brew ${c.argv.join(" ")}`);
    }
  });
});

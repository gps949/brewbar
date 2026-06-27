import { describe, expect, test } from "bun:test";
import { parseNpmList, parseNpmOutdated, parseNpmSearch } from "../src/providers/npm.ts";
import { parsePipList, parsePipOutdated } from "../src/providers/pip.ts";
import { parseCargoList, parseCargoSearch } from "../src/providers/cargo.ts";
import { parseGoVersionMod } from "../src/providers/go.ts";
import { npmProvider } from "../src/providers/npm.ts";
import { cargoProvider } from "../src/providers/cargo.ts";

describe("npm parsers", () => {
  test("list excludes npm itself", () => {
    const pkgs = parseNpmList(JSON.stringify({ dependencies: { "@google/gemini-cli": { version: "0.32.1" }, npm: { version: "11.7.0" } } }));
    expect(pkgs).toHaveLength(1);
    expect(pkgs[0]!.id).toBe("@google/gemini-cli");
    expect(pkgs[0]!.provider).toBe("npm");
    expect(pkgs[0]!.installedVersion).toBe("0.32.1");
  });
  test("outdated keeps only changed", () => {
    const rows = parseNpmOutdated(JSON.stringify({ foo: { current: "1.0.0", latest: "2.0.0" }, bar: { current: "1.0.0", latest: "1.0.0" } }));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({ id: "foo", name: "foo", installed: "1.0.0", latest: "2.0.0" });
  });
  test("search maps fields", () => {
    const e = parseNpmSearch(JSON.stringify([{ name: "foo", version: "1.2.3", description: "d" }]));
    expect(e[0]).toMatchObject({ id: "foo", version: "1.2.3", desc: "d", provider: "npm" });
  });
  test("build install/uninstall/upgrade argv", () => {
    expect(npmProvider.build("install", ["a", "b"]).argv).toEqual(["install", "-g", "a", "b"]);
    expect(npmProvider.build("uninstall", ["a"]).destructive).toBe(true);
    expect(npmProvider.build("upgrade", ["a"]).argv).toEqual(["install", "-g", "a@latest"]);
    expect(npmProvider.build("upgrade-all", []).argv).toEqual(["update", "-g"]);
  });
});

describe("pip parsers", () => {
  test("list + outdated", () => {
    expect(parsePipList(JSON.stringify([{ name: "requests", version: "2.0" }]))[0]!.id).toBe("requests");
    const o = parsePipOutdated(JSON.stringify([{ name: "requests", version: "2.0", latest_version: "2.1" }]));
    expect(o[0]).toEqual({ id: "requests", name: "requests", installed: "2.0", latest: "2.1" });
  });
});

describe("cargo parsers", () => {
  test("install --list", () => {
    const pkgs = parseCargoList("ripgrep v14.1.0:\n    rg\ncargo-edit v0.12.0:\n    cargo-add\n");
    expect(pkgs.map((p) => p.id)).toEqual(["ripgrep", "cargo-edit"]);
    expect(pkgs[0]!.installedVersion).toBe("14.1.0");
  });
  test("search", () => {
    const e = parseCargoSearch('ripgrep = "14.1.0"    # line-oriented search\nbat = "0.24.0"\n');
    expect(e[0]).toMatchObject({ id: "ripgrep", version: "14.1.0", desc: "line-oriented search" });
    expect(e[1]!.id).toBe("bat");
  });
  test("uninstall is destructive, install not", () => {
    expect(cargoProvider.build("uninstall", ["x"]).destructive).toBe(true);
    expect(cargoProvider.build("install", ["x"]).argv).toEqual(["install", "x"]);
  });
});

describe("go parser", () => {
  test("extracts module + version from `go version -m`", () => {
    const out = "/Users/x/go/bin/gopls: go1.23.1\n\tpath\tgolang.org/x/tools/gopls\n\tmod\tgolang.org/x/tools/gopls\tv0.16.1\th1:abc=\n";
    expect(parseGoVersionMod(out)).toEqual({ module: "golang.org/x/tools/gopls", version: "v0.16.1" });
  });
  test("returns null when no mod line", () => {
    expect(parseGoVersionMod("no mod here")).toBeNull();
  });
});

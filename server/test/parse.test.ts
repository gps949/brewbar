import { describe, expect, test } from "bun:test";
import {
  parseCleanupDryRun,
  parseConfig,
  parseInfo,
  parseLeaves,
  parseOutdated,
  parseServices,
  parseSize,
  parseTaps,
  toPackages,
} from "../src/brew/parse.ts";

const fx = (name: string) => Bun.file(`${import.meta.dir}/fixtures/${name}`).text();

describe("parseInfo", () => {
  test("parses formulae and casks with correct installed-state location", async () => {
    const info = parseInfo(await fx("info-installed.json"));
    expect(info.formulae).toHaveLength(3);
    expect(info.casks).toHaveLength(2);

    const fd = info.formulae.find((f) => f.name === "fd")!;
    expect(fd.installed[0]!.version).toBe("10.2.0");
    expect(fd.installed[0]!.installed_on_request).toBe(true);

    const onepw = info.casks.find((c) => c.token === "1password-cli")!;
    expect(onepw.name).toEqual(["1Password CLI"]); // cask name is an ARRAY
    expect(onepw.installed).toBe("2.34.1"); // scalar installed
    expect(onepw.auto_updates).toBeNull();
  });
});

describe("parseOutdated", () => {
  test("empty arrays mean all current", async () => {
    const o = parseOutdated(await fx("outdated-empty.json"));
    expect(o.formulae).toHaveLength(0);
    expect(o.casks).toHaveLength(0);
  });

  test("parses non-empty with pinned info", async () => {
    const o = parseOutdated(await fx("outdated-nonempty.json"));
    expect(o.formulae.map((f) => f.name)).toEqual(["openssl@3", "node"]);
    expect(o.formulae[1]!.pinned).toBe(true);
    expect(o.formulae[1]!.pinned_version).toBe("22.0.0");
    expect(o.casks[0]!.current_version).toBe("0.90");
  });
});

describe("parseServices", () => {
  test("parses array with status enum", async () => {
    const s = parseServices(await fx("services.json"));
    expect(s).toHaveLength(3);
    expect(s.find((x) => x.name === "php")!.status).toBe("started");
    expect(s.find((x) => x.name === "redis")!.exit_code).toBe(256);
    expect(s.find((x) => x.name === "cloudflared")!.user).toBeNull();
  });
});

describe("parseLeaves / parseTaps / parseConfig", () => {
  test("leaves are newline-delimited names", async () => {
    expect(parseLeaves(await fx("leaves.txt"))).toEqual(["fd", "openssl@3", "gh"]);
  });

  test("taps split into owner/repo", async () => {
    const taps = parseTaps(await fx("tap.txt"));
    expect(taps.find((t) => t.name === "henrygd/beszel")).toEqual({
      owner: "henrygd",
      repo: "beszel",
      name: "henrygd/beszel",
    });
  });

  test("config splits on first ': '", async () => {
    const cfg = parseConfig(await fx("config.txt"));
    expect(cfg.HOMEBREW_VERSION).toBe("6.0.5");
    expect(cfg.HOMEBREW_PREFIX).toBe("/opt/homebrew");
    expect(cfg["Rosetta 2"]).toBe("false");
  });
});

describe("parseSize / parseCleanupDryRun", () => {
  test("parses human sizes to bytes", () => {
    expect(parseSize("64B")).toBe(64);
    expect(parseSize("15.3MB")).toBe(Math.round(15.3 * 1024 * 1024));
    expect(parseSize("1.2GB")).toBe(Math.round(1.2 * 1024 ** 3));
    expect(parseSize("nonsense")).toBeNull();
  });

  test("extracts freeable space and removable paths", async () => {
    const c = parseCleanupDryRun(await fx("cleanup-dry-run.txt"));
    expect(c.freeable).toBe("5.6MB");
    expect(c.freeableBytes).toBe(Math.round(5.6 * 1024 * 1024));
    expect(c.paths).toHaveLength(3);
    expect(c.paths[0]).toBe("/Users/chenyanggao/Library/Logs/Homebrew/libngtcp2");
  });
});

describe("toPackages", () => {
  test("derives isDependencyOnly and unifies formula+cask", async () => {
    const info = parseInfo(await fx("info-installed.json"));
    const leaves = parseLeaves(await fx("leaves.txt")); // fd, openssl@3, gh
    const pkgs = toPackages(info, leaves);

    const abseil = pkgs.find((p) => p.id === "abseil")!;
    // installed, not installed_on_request, not in leaves -> dependency only
    expect(abseil.isDependencyOnly).toBe(true);

    const fd = pkgs.find((p) => p.id === "fd")!;
    expect(fd.isDependencyOnly).toBe(false);
    expect(fd.installedOnRequest).toBe(true);

    const onepw = pkgs.find((p) => p.id === "1password-cli")!;
    expect(onepw.kind).toBe("cask");
    expect(onepw.displayName).toBe("1Password CLI");
    expect(onepw.installedOnRequest).toBe(true);

    const rect = pkgs.find((p) => p.id === "rectangle")!;
    expect(rect.outdated).toBe(true);
  });
});

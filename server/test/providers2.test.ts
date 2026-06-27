import { describe, expect, test } from "bun:test";
import { parseBunList } from "../src/providers/bun.ts";
import { parsePnpmList } from "../src/providers/pnpm.ts";
import { parseGemList, parseGemOutdated, parseGemSearch } from "../src/providers/gem.ts";

describe("bun parser", () => {
  test("parses `bun pm ls -g` tree incl scoped", () => {
    const out = parseBunList("/Users/x node_modules (191)\n├── @kaitranntt/ccs@7.40.0\n├── pyright@1.1.408\n└── yaml-language-server@1.20.0\n");
    expect(out.map((p) => [p.id, p.installedVersion])).toEqual([
      ["@kaitranntt/ccs", "7.40.0"],
      ["pyright", "1.1.408"],
      ["yaml-language-server", "1.20.0"],
    ]);
    expect(out[0]!.provider).toBe("bun");
  });
});

describe("pnpm parser", () => {
  test("parses `pnpm ls -g --json` dependencies", () => {
    const json = JSON.stringify([{ path: "/x", dependencies: { typescript: { version: "5.7.0" }, eslint: { version: "9.0.0" } } }]);
    const out = parsePnpmList(json);
    expect(out.map((p) => p.id).sort()).toEqual(["eslint", "typescript"]);
  });
  test("handles empty global", () => {
    expect(parsePnpmList(JSON.stringify([{ path: "/x", private: false }]))).toEqual([]);
  });
});

describe("gem parsers", () => {
  test("list strips default: and takes first version", () => {
    const out = parseGemList("bigdecimal (default: 1.4.1)\nrails (7.1.0, 6.1.0)\n");
    expect(out.map((p) => [p.id, p.installedVersion])).toEqual([
      ["bigdecimal", "1.4.1"],
      ["rails", "7.1.0"],
    ]);
  });
  test("outdated parses 'name (cur < latest)'", () => {
    const out = parseGemOutdated("bigdecimal (1.4.1 < 4.1.2)\n");
    expect(out[0]).toEqual({ id: "bigdecimal", name: "bigdecimal", installed: "1.4.1", latest: "4.1.2" });
  });
  test("search parses entries", () => {
    expect(parseGemSearch("rails (7.1.0)\n")[0]).toMatchObject({ id: "rails", version: "7.1.0", provider: "gem" });
  });
});

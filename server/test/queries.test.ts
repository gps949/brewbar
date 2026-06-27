import { describe, expect, test } from "bun:test";
import { BrewQueries } from "../src/brew/queries.ts";
import type { Runner, RunResult } from "../src/brew/runCommand.ts";

const fx = (name: string) => Bun.file(`${import.meta.dir}/fixtures/${name}`).text();

/** A runner that maps the first arg to a canned stdout. */
function fakeRunner(map: Record<string, string>, calls: string[][] = []): Runner {
  return async (args): Promise<RunResult> => {
    calls.push(args);
    const key = args.join(" ");
    const match = Object.keys(map).find((k) => key.startsWith(k));
    return { stdout: match ? map[match]! : "", stderr: "", exitCode: 0 };
  };
}

describe("BrewQueries", () => {
  test("getInstalled parses info fixture", async () => {
    const q = new BrewQueries(fakeRunner({ "info --json=v2 --installed": await fx("info-installed.json") }));
    const info = await q.getInstalled();
    expect(info.formulae).toHaveLength(3);
  });

  test("getServices tolerates non-array output", async () => {
    const q = new BrewQueries(fakeRunner({ "services list --json": "Error: something\n" }));
    expect(await q.getServices()).toEqual([]);
  });

  test("getPackages merges installed + leaves + outdated", async () => {
    const calls: string[][] = [];
    const q = new BrewQueries(
      fakeRunner(
        {
          "info --json=v2 --installed": await fx("info-installed.json"),
          "leaves --installed-on-request": await fx("leaves.txt"),
          "outdated --json=v2 --greedy": await fx("outdated-nonempty.json"),
        },
        calls,
      ),
    );
    const pkgs = await q.getPackages();
    const openssl = pkgs.find((p) => p.id === "openssl@3")!;
    expect(openssl.outdated).toBe(true);
    // all three queries were issued
    expect(calls.length).toBe(3);
  });
});

import { describe, expect, test } from "bun:test";
import { BrewCache } from "../src/cache/store.ts";

describe("BrewCache", () => {
  test("loader called once within TTL, again after invalidate", async () => {
    const cache = new BrewCache(10_000);
    let calls = 0;
    const load = async () => {
      calls++;
      return calls;
    };
    expect(await cache.get("installed", load)).toBe(1);
    expect(await cache.get("installed", load)).toBe(1); // cached
    expect(calls).toBe(1);

    cache.invalidate(["installed"]);
    expect(await cache.get("installed", load)).toBe(2);
    expect(calls).toBe(2);
  });

  test("notifies invalidation listeners", () => {
    const cache = new BrewCache();
    const seen: string[][] = [];
    cache.onInvalidate((keys) => seen.push(keys));
    cache.invalidate(["installed", "outdated"]);
    expect(seen).toEqual([["installed", "outdated"]]);
  });

  test("ttl 0 always reloads", async () => {
    const cache = new BrewCache(0);
    let calls = 0;
    const load = async () => ++calls;
    await cache.get("k", load, 0);
    await cache.get("k", load, 0);
    expect(calls).toBe(2);
  });
});

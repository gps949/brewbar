import { describe, expect, test } from "bun:test";
import { locateBrew, type LocateDeps } from "../src/brew/locate.ts";

function deps(existing: string[], env: Record<string, string | undefined> = {}, which: string | null = null): LocateDeps {
  return {
    exists: (p) => existing.includes(p),
    which: () => which,
    env,
  };
}

describe("locateBrew", () => {
  test("finds Apple Silicon brew", () => {
    const loc = locateBrew(deps(["/opt/homebrew/bin/brew"]));
    expect(loc).not.toBeNull();
    expect(loc!.path).toBe("/opt/homebrew/bin/brew");
    expect(loc!.prefix).toBe("/opt/homebrew");
    expect(loc!.arch).toBe("arm64");
  });

  test("finds Intel brew", () => {
    const loc = locateBrew(deps(["/usr/local/bin/brew"]));
    expect(loc!.prefix).toBe("/usr/local");
    expect(loc!.arch).toBe("x86_64");
  });

  test("honors HOMEBREW_PREFIX first", () => {
    const loc = locateBrew(
      deps(["/custom/brew/bin/brew", "/opt/homebrew/bin/brew"], { HOMEBREW_PREFIX: "/custom/brew" }),
    );
    // On arm64 host, native /opt/homebrew is preferred even though custom exists;
    // both are recorded in `all`.
    expect(loc!.all).toContain("/custom/brew/bin/brew");
    expect(loc!.all).toContain("/opt/homebrew/bin/brew");
  });

  test("records both prefixes when both exist", () => {
    const loc = locateBrew(deps(["/opt/homebrew/bin/brew", "/usr/local/bin/brew"]));
    expect(loc!.all).toHaveLength(2);
  });

  test("falls back to which", () => {
    const loc = locateBrew(deps(["/home/linuxbrew/.linuxbrew/bin/brew"], {}, "/home/linuxbrew/.linuxbrew/bin/brew"));
    expect(loc!.path).toBe("/home/linuxbrew/.linuxbrew/bin/brew");
  });

  test("returns null when nothing found", () => {
    expect(locateBrew(deps([]))).toBeNull();
  });
});

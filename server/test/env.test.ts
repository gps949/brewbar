import { describe, expect, test } from "bun:test";
import { brewEnv } from "../src/brew/env.ts";

describe("brewEnv", () => {
  test("non-interactive includes color/emoji suppression", () => {
    const env = brewEnv();
    expect(env.HOMEBREW_NO_AUTO_UPDATE).toBe("1");
    expect(env.HOMEBREW_NO_COLOR).toBe("1");
    expect(env.HOMEBREW_NO_EMOJI).toBe("1");
    expect(env.HOMEBREW_NO_ANALYTICS).toBe("1");
  });

  test("pty mode omits color/emoji suppression", () => {
    const env = brewEnv({ pty: true });
    expect(env.HOMEBREW_NO_COLOR).toBeUndefined();
    expect(env.HOMEBREW_NO_EMOJI).toBeUndefined();
    expect(env.HOMEBREW_NO_AUTO_UPDATE).toBe("1");
  });

  test("dependentsCheck opt-out removes the suppression flag", () => {
    expect(brewEnv({ dependentsCheck: true }).HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK).toBeUndefined();
    expect(brewEnv().HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK).toBe("1");
  });

  test("analytics opt-in removes the no-analytics flag", () => {
    expect(brewEnv({ analytics: true }).HOMEBREW_NO_ANALYTICS).toBeUndefined();
  });
});

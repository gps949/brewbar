/**
 * Best-effort "is `latest` genuinely newer than `installed`" for the mixed
 * version schemes brewbar sees (semver, PEP 440, Go module tags). The goal is to
 * avoid FALSE "outdated" flags (prerelease installs, Go pseudo-versions) — when
 * we can't compare confidently we return false rather than guess.
 */

/** Go pseudo-version (vX.Y.Z-<timestamp>-<commit>) or a source/devel build. */
function isUncomparable(v: string): boolean {
  return /\(devel\)/.test(v) || /\d{14}-[0-9a-f]{12}/.test(v) || /\+|dirty/.test(v);
}

/** Leading numeric release, e.g. "v1.2.3-beta" -> [1,2,3]; null if none. */
function release(v: string): number[] | null {
  const m = v.replace(/^v/i, "").match(/^\d+(?:\.\d+)*/);
  if (!m) return null;
  return m[0].split(".").map((n) => parseInt(n, 10));
}

/** Whether a version string carries a prerelease marker after its release part. */
function hasPrerelease(v: string): boolean {
  const rest = v.replace(/^v/i, "").replace(/^\d+(?:\.\d+)*/, "");
  return /[a-z-]/i.test(rest);
}

export function isOutdated(installed: string | null, latest: string | null): boolean {
  if (!installed || !latest) return false;
  if (installed === latest) return false;
  if (isUncomparable(installed) || isUncomparable(latest)) return false;

  const ri = release(installed);
  const rl = release(latest);
  if (!ri || !rl) return false; // can't parse — don't guess

  const len = Math.max(ri.length, rl.length);
  for (let i = 0; i < len; i++) {
    const a = rl[i] ?? 0;
    const b = ri[i] ?? 0;
    if (a > b) return true;
    if (a < b) return false;
  }
  // Equal release numbers: a prerelease install is older than the stable latest.
  return hasPrerelease(installed) && !hasPrerelease(latest);
}

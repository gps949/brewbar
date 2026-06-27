import type { BrewfileItem, Package, Tap } from "@brewbar/shared";

export interface ParsedBrewfile {
  formulae: Set<string>;
  casks: Set<string>;
  taps: Set<string>;
}

/** Parse a Brewfile's `brew`/`cask`/`tap` directives. */
export function parseBrewfile(text: string): ParsedBrewfile {
  const formulae = new Set<string>();
  const casks = new Set<string>();
  const taps = new Set<string>();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^brew\s+"([^"]+)"/))) formulae.add(m[1]!.split("/").pop()!);
    else if ((m = line.match(/^cask\s+"([^"]+)"/))) casks.add(m[1]!);
    else if ((m = line.match(/^tap\s+"([^"]+)"/))) taps.add(m[1]!);
  }
  return { formulae, casks, taps };
}

/**
 * Diff a parsed Brewfile against the current state. `missing` = in the Brewfile
 * but not installed; `extra` = intentionally installed but not in the Brewfile.
 * (Default Brewfiles don't pin versions, so we compare presence, not drift.)
 */
export function diffBrewfile(parsed: ParsedBrewfile, packages: Package[], taps: Tap[]): { missing: BrewfileItem[]; extra: BrewfileItem[] } {
  const intentionalFormulae = new Set(
    packages.filter((p) => p.kind === "formula" && p.installedOnRequest).map((p) => p.id),
  );
  const installedCasks = new Set(packages.filter((p) => p.kind === "cask").map((p) => p.id));
  const installedTaps = new Set(taps.map((t) => t.name));

  const missing: BrewfileItem[] = [];
  const extra: BrewfileItem[] = [];

  for (const f of parsed.formulae) if (!intentionalFormulae.has(f)) missing.push({ id: f, kind: "formula" });
  for (const c of parsed.casks) if (!installedCasks.has(c)) missing.push({ id: c, kind: "cask" });
  for (const t of parsed.taps) if (!installedTaps.has(t)) missing.push({ id: t, kind: "tap" });

  for (const f of intentionalFormulae) if (!parsed.formulae.has(f)) extra.push({ id: f, kind: "formula" });
  for (const c of installedCasks) if (!parsed.casks.has(c)) extra.push({ id: c, kind: "cask" });
  // Taps: only flag third-party taps as extra (core/cask are implicit).
  for (const t of installedTaps)
    if (!parsed.taps.has(t) && !t.startsWith("homebrew/")) extra.push({ id: t, kind: "tap" });

  return { missing, extra };
}

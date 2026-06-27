// CommandSpec: a typed description of a brew action. The server's
// commandBuilder is the single source of truth that turns a CommandSpec into
// argv + a human preview string. The same builder feeds the preview UI, the
// executor, and the tests (preview == execution invariant).

/** brew distinguishes formulae from casks; other providers don't. */
export type BrewKind = "formula" | "cask";

export type CleanupVariant = "standard" | "prune-all" | "scrub";
export type ServiceAction = "start" | "stop" | "restart" | "run" | "kill";
export type BrewfileAction = "dump" | "install" | "check";

export type CommandSpec =
  | { type: "install"; kind: BrewKind; ids: string[] }
  | { type: "uninstall"; kind: BrewKind; ids: string[]; zap?: boolean }
  | { type: "reinstall"; kind: BrewKind; ids: string[] }
  | { type: "upgrade"; kind?: BrewKind; ids?: string[]; greedy?: boolean }
  | { type: "update" }
  | { type: "pin"; name: string }
  | { type: "unpin"; name: string }
  | { type: "cleanup"; variant?: CleanupVariant }
  | { type: "autoremove" }
  | { type: "tap"; repo: string }
  | { type: "untap"; repo: string }
  | { type: "service"; action: ServiceAction; name: string; boot?: boolean }
  | {
      type: "brewfile";
      action: BrewfileAction;
      file: string;
      noUpgrade?: boolean;
      cleanup?: boolean;
    }
  | { type: "link"; name: string; force?: boolean }
  | { type: "unlink"; name: string }
  | { type: "doctor" };

export type CommandType = CommandSpec["type"];

export interface BuiltCommand {
  /** argv passed to the brew binary (excludes the binary itself). */
  argv: string[];
  /** Human-readable single line: `brew <argv...>`. */
  preview: string;
  /** Needs an interactive PTY (e.g. casks that may prompt for sudo). */
  needsPty: boolean;
  /** Must run via `sudo` (boot-level services). Implies PTY. */
  sudo: boolean;
  /** Irreversible / data-losing — UI must confirm. */
  destructive: boolean;
  /** Supports a `-n/--dry-run` preview. */
  dryRunnable: boolean;
  /** Cache keys to invalidate after this command finishes. */
  affects: string[];
}

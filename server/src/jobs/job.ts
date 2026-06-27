import type { BuiltCommand, CommandSpec, Job, JobRequest } from "@brewbar/shared";
import { buildCommand, withDryRun } from "./commandBuilder.ts";

export interface MakeJobInput {
  request: JobRequest;
  built: BuiltCommand;
  bin: string;
  label: string;
  dryRun?: boolean;
  now?: () => number;
}

/** Construct a queued Job from an already-built command + the binary to run. */
export function makeJob(input: MakeJobInput): Job {
  const now = input.now ?? Date.now;
  let built = input.built;
  const dryRun = !!input.dryRun && built.dryRunnable;
  if (dryRun) built = withDryRun(built);
  return {
    id: crypto.randomUUID(),
    request: input.request,
    providerId: input.request.provider,
    label: dryRun ? `${input.label} (dry-run)` : input.label,
    cmdPreview: built.preview,
    bin: input.bin,
    argv: built.argv,
    status: "queued",
    needsPty: built.needsPty,
    sudo: built.sudo,
    createdAt: now(),
    startedAt: null,
    endedAt: null,
    exitCode: null,
    signalCode: null,
    affects: dryRun ? [] : built.affects,
  };
}

export interface CreateJobOpts {
  dryRun?: boolean;
  now?: () => number;
  /** brew binary path (defaults to "brew" for tests that don't spawn). */
  bin?: string;
}

/** Brew convenience: build a Job straight from a brew CommandSpec. */
export function createJob(spec: CommandSpec, label: string, opts: CreateJobOpts = {}): Job {
  return makeJob({
    request: { provider: "brew", spec },
    built: buildCommand(spec),
    bin: opts.bin ?? "brew",
    label,
    dryRun: opts.dryRun,
    now: opts.now,
  });
}

/** Default human label from a brew spec. */
export function defaultLabel(spec: CommandSpec): string {
  switch (spec.type) {
    case "install":
      return `Install ${spec.ids.join(", ")}`;
    case "uninstall":
      return `Uninstall ${spec.ids.join(", ")}`;
    case "reinstall":
      return `Reinstall ${spec.ids.join(", ")}`;
    case "upgrade":
      return spec.ids?.length ? `Upgrade ${spec.ids.join(", ")}` : "Upgrade all";
    case "update":
      return "Update Homebrew";
    case "pin":
      return `Pin ${spec.name}`;
    case "unpin":
      return `Unpin ${spec.name}`;
    case "cleanup":
      return "Cleanup";
    case "autoremove":
      return "Autoremove orphans";
    case "tap":
      return `Tap ${spec.repo}`;
    case "untap":
      return `Untap ${spec.repo}`;
    case "service":
      return `${spec.action} ${spec.name}`;
    case "brewfile":
      return `Brewfile ${spec.action}`;
    case "link":
      return `Link ${spec.name}`;
    case "unlink":
      return `Unlink ${spec.name}`;
    case "doctor":
      return "brew doctor";
  }
}

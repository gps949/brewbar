import type { BuiltCommand, CommandSpec } from "@brewbar/shared";

const INSTALLED = ["installed", "outdated"];
const INSTALLED_CATALOG = ["installed", "outdated", "catalog"];

/**
 * The single source of truth that turns a CommandSpec into brew argv. The
 * preview UI, the executor, and tests all consume this — guaranteeing that
 * what the user sees is exactly what runs.
 */
export function buildCommand(spec: CommandSpec): BuiltCommand {
  const c = build(spec);
  return {
    ...c,
    preview: `brew ${c.argv.join(" ")}`,
  };
}

type Partial0 = Omit<BuiltCommand, "preview">;

function kindFlag(kind: "formula" | "cask"): string {
  return kind === "formula" ? "--formula" : "--cask";
}

function build(spec: CommandSpec): Partial0 {
  switch (spec.type) {
    case "install":
      return {
        argv: ["install", kindFlag(spec.kind), "--no-ask", ...spec.ids],
        needsPty: spec.kind === "cask",
        sudo: false,
        destructive: false,
        dryRunnable: true,
        affects: INSTALLED_CATALOG,
      };

    case "reinstall":
      return {
        argv: ["reinstall", kindFlag(spec.kind), "--no-ask", ...spec.ids],
        needsPty: spec.kind === "cask",
        sudo: false,
        destructive: false,
        dryRunnable: false,
        affects: INSTALLED,
      };

    case "uninstall":
      return {
        argv: ["uninstall", kindFlag(spec.kind), ...(spec.zap ? ["--zap"] : []), ...spec.ids],
        needsPty: spec.kind === "cask",
        sudo: false,
        destructive: true,
        dryRunnable: false,
        affects: INSTALLED,
      };

    case "upgrade": {
      const argv = ["upgrade"];
      if (spec.kind) argv.push(kindFlag(spec.kind));
      argv.push("--no-ask");
      if (spec.greedy) argv.push("--greedy");
      if (spec.ids && spec.ids.length) argv.push(...spec.ids);
      return {
        argv,
        needsPty: spec.kind === "cask",
        sudo: false,
        destructive: false,
        dryRunnable: true,
        affects: INSTALLED,
      };
    }

    case "update":
      return { argv: ["update"], needsPty: false, sudo: false, destructive: false, dryRunnable: false, affects: ["installed", "outdated", "catalog"] };

    case "pin":
      return { argv: ["pin", spec.name], needsPty: false, sudo: false, destructive: false, dryRunnable: false, affects: INSTALLED };
    case "unpin":
      return { argv: ["unpin", spec.name], needsPty: false, sudo: false, destructive: false, dryRunnable: false, affects: INSTALLED };

    case "cleanup": {
      const variant = spec.variant ?? "standard";
      const argv = ["cleanup"];
      if (variant === "prune-all") argv.push("--prune=all");
      if (variant === "scrub") argv.push("-s");
      return {
        argv,
        needsPty: false,
        sudo: false,
        destructive: variant !== "standard",
        dryRunnable: true,
        affects: ["cache"],
      };
    }

    case "autoremove":
      return { argv: ["autoremove"], needsPty: false, sudo: false, destructive: true, dryRunnable: true, affects: INSTALLED };

    case "tap":
      return { argv: ["tap", spec.repo], needsPty: false, sudo: false, destructive: false, dryRunnable: false, affects: ["taps", "catalog"] };
    case "untap":
      return { argv: ["untap", spec.repo], needsPty: false, sudo: false, destructive: true, dryRunnable: false, affects: ["taps", "catalog"] };

    case "service": {
      const argv = ["services", spec.action, spec.name];
      return {
        argv,
        needsPty: !!spec.boot,
        sudo: !!spec.boot,
        destructive: false,
        dryRunnable: false,
        affects: ["services"],
      };
    }

    case "brewfile": {
      if (spec.action === "dump")
        return { argv: ["bundle", "dump", `--file=${spec.file}`, "--force", "--describe"], needsPty: false, sudo: false, destructive: false, dryRunnable: false, affects: [] };
      if (spec.action === "check")
        return { argv: ["bundle", "check", `--file=${spec.file}`], needsPty: false, sudo: false, destructive: false, dryRunnable: false, affects: [] };
      // install
      const argv = ["bundle", "install", `--file=${spec.file}`];
      if (spec.noUpgrade) argv.push("--no-upgrade");
      if (spec.cleanup) argv.push("--cleanup");
      return { argv, needsPty: false, sudo: false, destructive: !!spec.cleanup, dryRunnable: false, affects: INSTALLED };
    }

    case "link":
      return { argv: ["link", ...(spec.force ? ["-f"] : []), spec.name], needsPty: false, sudo: false, destructive: false, dryRunnable: false, affects: INSTALLED };
    case "unlink":
      return { argv: ["unlink", spec.name], needsPty: false, sudo: false, destructive: false, dryRunnable: false, affects: INSTALLED };

    case "doctor":
      return { argv: ["doctor"], needsPty: false, sudo: false, destructive: false, dryRunnable: false, affects: [] };
  }
}

/** Append the dry-run flag to a dryRunnable command's argv. */
export function withDryRun(built: BuiltCommand): BuiltCommand {
  if (!built.dryRunnable) return built;
  const argv = [...built.argv];
  // brew uses -n/--dry-run consistently for install/upgrade/cleanup/autoremove.
  argv.splice(1, 0, "--dry-run");
  return { ...built, argv, preview: `brew ${argv.join(" ")}` };
}

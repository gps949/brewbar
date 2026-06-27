import { brewEnv, type BrewEnvOptions } from "./env.ts";

export interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface RunOptions extends BrewEnvOptions {
  /** Treat a non-zero exit as success and just return it (don't throw). */
  allowFailure?: boolean;
}

/** A runner abstracts the spawn boundary so tests can inject fixtures. */
export type Runner = (args: string[], opts?: RunOptions) => Promise<RunResult>;

/** Real runner backed by Bun.spawn. Reads collect full output (no streaming). */
export function makeRunner(brewPath: string): Runner {
  return async (args, opts = {}) => {
    const proc = Bun.spawn([brewPath, ...args], {
      env: { ...process.env, ...brewEnv(opts) },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    if (exitCode !== 0 && !opts.allowFailure) {
      const err = new Error(`brew ${args.join(" ")} exited ${exitCode}: ${stderr.trim()}`);
      (err as Error & { result: RunResult }).result = { stdout, stderr, exitCode };
      throw err;
    }
    return { stdout, stderr, exitCode };
  };
}

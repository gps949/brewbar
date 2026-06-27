import type { Job, LogTag } from "@brewbar/shared";
import { brewEnv, type BrewEnvOptions } from "./env.ts";
import { streamLines } from "../util/streamLines.ts";

export type LineEmit = (tag: LogTag, line: string) => void;
export type DataEmit = (data: string) => void;

export interface RunResultExit {
  exitCode: number | null;
  signalCode: string | null;
}

export type JobRunOpts = Pick<BrewEnvOptions, "dependentsCheck" | "analytics">;

/** Spawned-process shape we depend on (subset of Bun.Subprocess). */
export interface SpawnedProc {
  stdout: ReadableStream<Uint8Array>;
  stderr: ReadableStream<Uint8Array>;
  exited: Promise<number>;
  signalCode: string | null;
  kill(signal?: number | NodeJS.Signals): void;
}

/** Pipe a process's stdout/stderr line-by-line to `emit`; abort kills it. */
export async function pipeProcess(
  proc: SpawnedProc,
  emit: LineEmit,
  signal?: AbortSignal,
): Promise<RunResultExit> {
  const onAbort = () => proc.kill("SIGTERM");
  if (signal) {
    if (signal.aborted) proc.kill("SIGTERM");
    else signal.addEventListener("abort", onAbort);
  }
  try {
    const streaming = Promise.all([
      streamLines(proc.stdout, (l) => emit("stdout", l)),
      streamLines(proc.stderr, (l) => emit("stderr", l)),
    ]);
    const exitCode = await proc.exited;
    if (signal?.aborted) {
      // A killed process may have grandchildren still holding the output fds,
      // so the streams won't EOF. Give them a brief grace, then bail.
      await Promise.race([streaming, new Promise((r) => setTimeout(r, 200))]);
    } else {
      await streaming;
    }
    return { exitCode, signalCode: proc.signalCode };
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
}

/** Run a non-interactive job, streaming line logs. Spawns `job.bin`. */
export async function runJob(
  job: Job,
  opts: JobRunOpts,
  emit: LineEmit,
  signal: AbortSignal,
): Promise<RunResultExit> {
  const [bin, ...args] = job.sudo ? ["sudo", job.bin, ...job.argv] : [job.bin, ...job.argv];
  // brew env is harmless for other tools; only brew reads HOMEBREW_*.
  const proc = Bun.spawn([bin!, ...args], {
    env: { ...process.env, ...brewEnv({ pty: false, ...opts }) },
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  return pipeProcess(proc as unknown as SpawnedProc, emit, signal);
}

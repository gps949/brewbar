import type { Job } from "@brewbar/shared";
import { brewEnv } from "./env.ts";
import type { DataEmit, JobRunOpts, RunResultExit } from "./runJob.ts";

export interface PtyHandle {
  /** Forward keystrokes (incl. sudo password / y-n) to the program. */
  write(data: string): void;
  resize(cols: number, rows: number): void;
  done: Promise<RunResultExit>;
}

/**
 * Run an interactive job inside a real pseudo-terminal using the macOS-native
 * `script` utility (no native dependency): `script -q /dev/null <cmd...>`.
 * `script` allocates a PTY and connects its stdin to the program, so we can
 * forward the user's keystrokes (including sudo passwords) over the WebSocket.
 * Raw terminal bytes (ANSI/progress) stream out via `onData`.
 */
export function runPty(
  job: Job,
  opts: JobRunOpts,
  onData: DataEmit,
  signal: AbortSignal,
): PtyHandle {
  const inner = job.sudo ? ["sudo", job.bin, ...job.argv] : [job.bin, ...job.argv];
  const proc = Bun.spawn(["script", "-q", "/dev/null", ...inner], {
    env: { ...process.env, ...brewEnv({ pty: true, ...opts }), TERM: process.env.TERM || "xterm-256color" },
    stdout: "pipe",
    stderr: "pipe",
    stdin: "pipe",
  });

  const decoder = new TextDecoder();
  const pump = async (stream: ReadableStream<Uint8Array>) => {
    for await (const chunk of stream as unknown as AsyncIterable<Uint8Array>) {
      onData(decoder.decode(chunk));
    }
  };
  void pump(proc.stdout as unknown as ReadableStream<Uint8Array>);
  void pump(proc.stderr as unknown as ReadableStream<Uint8Array>);

  const onAbort = () => proc.kill("SIGTERM");
  if (signal.aborted) proc.kill("SIGTERM");
  else signal.addEventListener("abort", onAbort);

  const done: Promise<RunResultExit> = (async () => {
    const exitCode = await proc.exited;
    signal.removeEventListener("abort", onAbort);
    return { exitCode, signalCode: proc.signalCode };
  })();

  const stdin = proc.stdin;
  return {
    write(data: string) {
      try {
        stdin.write(data);
        stdin.flush();
      } catch {
        /* stream closed */
      }
    },
    resize() {
      // `script` doesn't expose a clean resize hook; rows/cols are best-effort.
    },
    done,
  };
}

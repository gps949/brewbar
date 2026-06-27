export interface CaptureResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/** Run a command and capture its output (no shell, argv array). */
export async function capture(
  bin: string,
  args: string[],
  env?: Record<string, string>,
  timeoutMs?: number,
): Promise<CaptureResult> {
  const proc = Bun.spawn([bin, ...args], {
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
    // Kill a stalled child (e.g. `du` on a slow/stale mount) instead of hanging.
    ...(timeoutMs ? { timeout: timeoutMs, killSignal: "SIGKILL" as const } : {}),
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { stdout, stderr, exitCode };
}

export function safeJson<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

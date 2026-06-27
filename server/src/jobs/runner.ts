import type { BuiltCommand, Job, JobRequest, LogLine } from "@brewbar/shared";
import { JobQueue } from "./queue.ts";
import { JobRegistry } from "./registry.ts";
import { makeJob, defaultLabel } from "./job.ts";
import { runJob, type JobRunOpts, type LineEmit, type RunResultExit } from "../brew/runJob.ts";
import { runPty, type PtyHandle } from "../brew/runPty.ts";

export interface RunnerSink {
  log(jobId: string, lines: LogLine[]): void;
  pty(jobId: string, data: string): void;
  status(job: Job): void;
  done(job: Job): void;
}

/** Resolve a request into a runnable command + binary. null if unavailable. */
export type Rebuild = (req: JobRequest) => { built: BuiltCommand; bin: string } | null;

function labelFor(req: JobRequest): string {
  if (req.provider === "brew") return defaultLabel(req.spec);
  const verb = req.action === "upgrade-all" ? "Upgrade all" : req.action;
  const ids = req.ids?.join(", ") ?? "";
  return `${req.provider}: ${verb}${ids ? ` ${ids}` : ""}`;
}

/**
 * Orchestrates job execution across all providers: builds jobs, serializes
 * them through the queue, runs each via streamed pipe (or PTY for interactive
 * brew casks), and keeps a registry of logs for backfill.
 */
export class JobRunner {
  private readonly queue: JobQueue;
  private readonly ptys = new Map<string, PtyHandle>();

  constructor(
    readonly registry: JobRegistry,
    private readonly opts: JobRunOpts,
    private readonly sink: RunnerSink,
    private readonly rebuild: Rebuild,
  ) {
    this.queue = new JobQueue((job) => this.sink.status(job));
  }

  submit(request: JobRequest, opts: { label?: string; dryRun?: boolean } = {}): Job | null {
    const resolved = this.rebuild(request);
    if (!resolved) return null;
    const job = makeJob({
      request,
      built: resolved.built,
      bin: resolved.bin,
      label: opts.label ?? labelFor(request),
      dryRun: opts.dryRun,
    });
    this.registry.add(job);
    void this.queue.enqueue(job, (j, signal) => this.exec(j, signal)).then((done) => this.sink.done(done));
    return job;
  }

  retry(jobId: string): Job | undefined {
    const old = this.registry.get(jobId);
    return old ? (this.submit(old.request, { label: old.label }) ?? undefined) : undefined;
  }

  private exec(job: Job, signal: AbortSignal): Promise<RunResultExit> {
    const emitLine: LineEmit = (tag, line) => {
      const l: LogLine = { tag, line };
      this.registry.appendLog(job.id, [l]);
      this.sink.log(job.id, [l]);
    };

    if (job.needsPty) {
      const pty = runPty(
        job,
        this.opts,
        (data) => {
          this.registry.appendLog(job.id, [{ tag: "stdout", line: data }]);
          this.sink.pty(job.id, data);
        },
        signal,
      );
      this.ptys.set(job.id, pty);
      return pty.done.finally(() => this.ptys.delete(job.id));
    }

    return runJob(job, this.opts, emitLine, signal);
  }

  writeStdin(jobId: string, data: string): void {
    this.ptys.get(jobId)?.write(data);
  }

  resize(jobId: string, cols: number, rows: number): void {
    this.ptys.get(jobId)?.resize(cols, rows);
  }

  cancel(jobId: string): void {
    this.queue.cancel(jobId);
  }

  active(): Job[] {
    return this.queue.active();
  }
}

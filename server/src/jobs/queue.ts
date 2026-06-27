import type { Job } from "@brewbar/shared";

/** Executes a job; resolves with its exit/signal. Receives an AbortSignal. */
export type JobExecutor = (
  job: Job,
  signal: AbortSignal,
) => Promise<{ exitCode: number | null; signalCode: string | null }>;

/**
 * FIFO queue with concurrency 1. Homebrew holds global locks, so mutations
 * must be serialized. A failed job never breaks the chain.
 */
export class JobQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private controllers = new Map<string, AbortController>();
  private jobs = new Map<string, Job>();

  constructor(private readonly onUpdate: (job: Job) => void = () => {}) {}

  enqueue(job: Job, exec: JobExecutor): Promise<Job> {
    this.jobs.set(job.id, job);
    this.onUpdate(job);
    const run = this.tail.then(() => this.run(job, exec));
    // Keep the chain alive even if a job throws.
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async run(job: Job, exec: JobExecutor): Promise<Job> {
    // Cancelled while still queued.
    if (job.status === "cancelled") {
      this.finish(job);
      return job;
    }
    const ac = new AbortController();
    this.controllers.set(job.id, ac);
    job.status = "running";
    job.startedAt = Date.now();
    this.onUpdate(job);

    try {
      const { exitCode, signalCode } = await exec(job, ac.signal);
      job.exitCode = exitCode;
      job.signalCode = signalCode;
      job.status = ac.signal.aborted ? "cancelled" : exitCode === 0 ? "succeeded" : "failed";
    } catch {
      job.status = ac.signal.aborted ? "cancelled" : "failed";
    } finally {
      this.controllers.delete(job.id);
      this.finish(job);
    }
    return job;
  }

  private finish(job: Job): void {
    job.endedAt = Date.now();
    this.jobs.delete(job.id);
    this.onUpdate(job);
  }

  /** Abort a running job, or mark a still-queued job cancelled. */
  cancel(id: string): void {
    const ac = this.controllers.get(id);
    if (ac) {
      ac.abort();
      return;
    }
    const job = this.jobs.get(id);
    if (job && job.status === "queued") {
      job.status = "cancelled";
      this.onUpdate(job);
    }
  }

  /** Jobs currently queued or running. */
  active(): Job[] {
    return [...this.jobs.values()];
  }
}

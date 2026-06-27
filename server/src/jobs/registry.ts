import type { Job, LogLine } from "@brewbar/shared";
import { RingBuffer } from "../util/ringBuffer.ts";

const RECENT_CAPACITY = 50;
const LOG_CAPACITY = 2000;

/**
 * Tracks all jobs (active + recent) and keeps a per-job ring buffer of log
 * lines so a late-joining WS client can backfill the console.
 */
export class JobRegistry {
  private byId = new Map<string, Job>();
  private order: string[] = [];
  private logs = new Map<string, RingBuffer<LogLine>>();

  add(job: Job): void {
    this.byId.set(job.id, job);
    this.logs.set(job.id, new RingBuffer<LogLine>(LOG_CAPACITY));
    this.order.push(job.id);
    this.prune();
  }

  get(id: string): Job | undefined {
    return this.byId.get(id);
  }

  appendLog(id: string, lines: LogLine[]): void {
    this.logs.get(id)?.pushAll(lines);
  }

  getLog(id: string): LogLine[] {
    return this.logs.get(id)?.toArray() ?? [];
  }

  /** Most-recent-first list for the queue/history UI. */
  list(): Job[] {
    return this.order
      .map((id) => this.byId.get(id))
      .filter((j): j is Job => !!j)
      .reverse();
  }

  private prune(): void {
    // Keep all active jobs + up to RECENT_CAPACITY finished ones.
    while (this.order.length > RECENT_CAPACITY) {
      const oldestId = this.order[0]!;
      const job = this.byId.get(oldestId);
      if (job && (job.status === "queued" || job.status === "running")) {
        // Don't evict active jobs; stop pruning.
        break;
      }
      this.order.shift();
      this.byId.delete(oldestId);
      this.logs.delete(oldestId);
    }
  }
}

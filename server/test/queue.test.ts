import { describe, expect, test } from "bun:test";
import { JobQueue, type JobExecutor } from "../src/jobs/queue.ts";
import { createJob } from "../src/jobs/job.ts";
import type { Job } from "@brewbar/shared";

const mk = (label: string): Job => createJob({ type: "doctor" }, label);

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("JobQueue", () => {
  test("runs jobs FIFO, one at a time", async () => {
    const q = new JobQueue();
    const order: string[] = [];
    const exec: JobExecutor = async (job) => {
      order.push(`start:${job.label}`);
      await new Promise((r) => setTimeout(r, 5));
      order.push(`end:${job.label}`);
      return { exitCode: 0, signalCode: null };
    };
    await Promise.all([q.enqueue(mk("a"), exec), q.enqueue(mk("b"), exec), q.enqueue(mk("c"), exec)]);
    expect(order).toEqual(["start:a", "end:a", "start:b", "end:b", "start:c", "end:c"]);
  });

  test("a failing job does not break the chain", async () => {
    const q = new JobQueue();
    const ran: string[] = [];
    const exec: JobExecutor = async (job) => {
      ran.push(job.label);
      if (job.label === "boom") throw new Error("boom");
      return { exitCode: 0, signalCode: null };
    };
    const boom = mk("boom");
    const after = mk("after");
    await Promise.allSettled([q.enqueue(boom, exec), q.enqueue(after, exec)]);
    expect(ran).toEqual(["boom", "after"]);
    expect(boom.status).toBe("failed");
    expect(after.status).toBe("succeeded");
  });

  test("non-zero exit -> failed", async () => {
    const q = new JobQueue();
    const job = mk("x");
    await q.enqueue(job, async () => ({ exitCode: 1, signalCode: null }));
    expect(job.status).toBe("failed");
  });

  test("cancel a running job -> cancelled", async () => {
    const q = new JobQueue();
    const job = mk("long");
    const d = deferred<{ exitCode: number | null; signalCode: string | null }>();
    const exec: JobExecutor = (_job, signal) => {
      signal.addEventListener("abort", () => d.resolve({ exitCode: null, signalCode: "SIGTERM" }));
      return d.promise;
    };
    const p = q.enqueue(job, exec);
    await new Promise((r) => setTimeout(r, 5));
    q.cancel(job.id);
    await p;
    expect(job.status).toBe("cancelled");
  });

  test("cancel a queued job before it starts -> cancelled, never executed", async () => {
    const q = new JobQueue();
    const blocker = mk("blocker");
    const queued = mk("queued");
    const ran: string[] = [];
    const block = deferred<void>();
    const exec: JobExecutor = async (job) => {
      ran.push(job.label);
      if (job.label === "blocker") await block.promise;
      return { exitCode: 0, signalCode: null };
    };
    const p1 = q.enqueue(blocker, exec);
    const p2 = q.enqueue(queued, exec);
    await new Promise((r) => setTimeout(r, 5));
    q.cancel(queued.id); // still queued behind blocker
    block.resolve();
    await Promise.all([p1, p2]);
    expect(ran).toEqual(["blocker"]); // queued never ran
    expect(queued.status).toBe("cancelled");
  });
});

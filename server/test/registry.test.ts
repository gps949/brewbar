import { describe, expect, test } from "bun:test";
import { JobRegistry } from "../src/jobs/registry.ts";
import { createJob } from "../src/jobs/job.ts";

describe("JobRegistry", () => {
  test("stores, looks up, and backfills logs", () => {
    const reg = new JobRegistry();
    const job = createJob({ type: "doctor" }, "doctor");
    reg.add(job);
    reg.appendLog(job.id, [{ tag: "stdout", line: "hello" }]);
    reg.appendLog(job.id, [{ tag: "stderr", line: "warn" }]);
    expect(reg.get(job.id)).toBe(job);
    expect(reg.getLog(job.id)).toEqual([
      { tag: "stdout", line: "hello" },
      { tag: "stderr", line: "warn" },
    ]);
  });

  test("list is most-recent-first", () => {
    const reg = new JobRegistry();
    const a = createJob({ type: "doctor" }, "a");
    const b = createJob({ type: "doctor" }, "b");
    reg.add(a);
    reg.add(b);
    expect(reg.list().map((j) => j.label)).toEqual(["b", "a"]);
  });
});

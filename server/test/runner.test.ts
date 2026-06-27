import { describe, expect, test } from "bun:test";
import { JobRunner, type RunnerSink, type Rebuild } from "../src/jobs/runner.ts";
import { JobRegistry } from "../src/jobs/registry.ts";
import { buildCommand } from "../src/jobs/commandBuilder.ts";
import type { Job, LogLine } from "@brewbar/shared";

function collectingSink() {
  const logs: Record<string, LogLine[]> = {};
  const done: Job[] = [];
  const sink: RunnerSink = {
    log: (id, lines) => {
      (logs[id] ??= []).push(...lines);
    },
    pty: () => {},
    status: () => {},
    done: (job) => done.push(job),
  };
  return { sink, logs, done };
}

// Rebuild brew jobs against /bin/echo so we don't touch real brew.
const rebuild: Rebuild = (req) =>
  req.provider === "brew" ? { built: buildCommand(req.spec), bin: "/bin/echo" } : null;

describe("JobRunner", () => {
  test("runs a non-pty job, streams output, marks succeeded", async () => {
    const { sink, logs, done } = collectingSink();
    const reg = new JobRegistry();
    const runner = new JobRunner(reg, {}, sink, rebuild);

    // spec "doctor" -> argv ["doctor"] -> `/bin/echo doctor` prints "doctor"
    const job = runner.submit({ provider: "brew", spec: { type: "doctor" } }, { label: "echo test" })!;
    expect(job).not.toBeNull();

    await new Promise((r) => setTimeout(r, 100));

    expect(done).toHaveLength(1);
    expect(done[0]!.status).toBe("succeeded");
    expect(logs[job.id]!.some((l) => l.line.includes("doctor"))).toBe(true);
    expect(reg.getLog(job.id).length).toBeGreaterThan(0);
  });

  test("returns null when the provider is unavailable", () => {
    const { sink } = collectingSink();
    const runner = new JobRunner(new JobRegistry(), {}, sink, () => null);
    expect(runner.submit({ provider: "brew", spec: { type: "doctor" } })).toBeNull();
  });
});

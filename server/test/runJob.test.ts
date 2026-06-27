import { describe, expect, test } from "bun:test";
import { pipeProcess, type SpawnedProc } from "../src/brew/runJob.ts";

/** Spawn a real shell process and adapt it to SpawnedProc. */
function sh(script: string): SpawnedProc {
  const proc = Bun.spawn(["/bin/sh", "-c", script], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  return proc as unknown as SpawnedProc;
}

describe("pipeProcess", () => {
  test("emits stdout and stderr lines and captures exit code", async () => {
    const lines: string[] = [];
    const res = await pipeProcess(
      sh("printf 'out1\\nout2\\n'; printf 'err1\\n' 1>&2; exit 0"),
      (tag, line) => lines.push(`${tag}:${line}`),
    );
    expect(res.exitCode).toBe(0);
    expect(lines).toContain("stdout:out1");
    expect(lines).toContain("stdout:out2");
    expect(lines).toContain("stderr:err1");
  });

  test("propagates non-zero exit", async () => {
    const res = await pipeProcess(sh("exit 3"), () => {});
    expect(res.exitCode).toBe(3);
  });

  test("abort kills the process", async () => {
    const ac = new AbortController();
    const p = pipeProcess(sh("sleep 5; echo done"), () => {}, ac.signal);
    setTimeout(() => ac.abort(), 20);
    const res = await p;
    expect(res.exitCode !== 0 || res.signalCode !== null).toBe(true);
  });
});

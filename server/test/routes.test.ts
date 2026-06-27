import { describe, expect, test } from "bun:test";
import { createContext } from "../src/context.ts";
import { createApp } from "../src/server.ts";
import { BrewQueries } from "../src/brew/queries.ts";
import type { Runner, RunResult } from "../src/brew/runCommand.ts";
import type { BrewLocation } from "../src/brew/locate.ts";

const fx = (name: string) => Bun.file(`${import.meta.dir}/fixtures/${name}`).text();

function fakeRunner(map: Record<string, string>): Runner {
  return async (args): Promise<RunResult> => {
    const key = args.join(" ");
    const match = Object.keys(map).find((k) => key.startsWith(k));
    return { stdout: match ? map[match]! : "", stderr: "", exitCode: 0 };
  };
}

// brew bin points at /bin/echo so a submitted job runs harmlessly.
const FAKE_LOC: BrewLocation = { path: "/bin/echo", prefix: "/opt/homebrew", arch: "arm64", all: ["/bin/echo"] };
const OPTS = { webDist: "/nonexistent" };

async function brewCtx() {
  const map = {
    "info --json=v2 --installed": await fx("info-installed.json"),
    "leaves --installed-on-request": await fx("leaves.txt"),
    "outdated --json=v2 --greedy": await fx("outdated-empty.json"),
    "services list --json": await fx("services.json"),
    tap: await fx("tap.txt"),
    config: await fx("config.txt"),
    "--cache": "/Users/x/Library/Caches/Homebrew\n",
  };
  const queries = new BrewQueries(fakeRunner(map));
  return createContext({ token: "t", location: FAKE_LOC, queries });
}

describe("routes", () => {
  test("health needs no auth", async () => {
    const ctx = createContext({ token: "t", location: null });
    const { app } = createApp(ctx, OPTS);
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, brewFound: false });
  });

  test("api rejects missing token (401)", async () => {
    const ctx = createContext({ token: "t", location: null });
    const { app } = createApp(ctx, OPTS);
    const res = await app.request("/api/system");
    expect(res.status).toBe(401);
  });

  test("brew-not-found returns 503 on data routes", async () => {
    const ctx = createContext({ token: "t", location: null });
    const { app } = createApp(ctx, OPTS);
    const res = await app.request("/api/packages?token=t");
    expect(res.status).toBe(503);
  });

  test("command/preview works without brew", async () => {
    const ctx = createContext({ token: "t", location: null });
    const { app } = createApp(ctx, OPTS);
    const res = await app.request("/api/command/preview", {
      method: "POST",
      headers: { Authorization: "Bearer t", "Content-Type": "application/json" },
      body: JSON.stringify({ spec: { type: "install", kind: "formula", ids: ["fd"] } }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ preview: "brew install --formula --no-ask fd" });
  });

  test("GET /packages returns unified list", async () => {
    const ctx = await brewCtx();
    const { app } = createApp(ctx, OPTS);
    const res = await app.request("/api/packages?token=t");
    expect(res.status).toBe(200);
    const pkgs = (await res.json()) as Array<{ id: string }>;
    expect(pkgs.find((p) => p.id === "1password-cli")).toBeDefined();
  });

  test("GET /system reports counts", async () => {
    const ctx = await brewCtx();
    const { app } = createApp(ctx, OPTS);
    const res = await app.request("/api/system?token=t");
    const sys = (await res.json()) as { counts: { formulae: number; casks: number; taps: number } };
    expect(sys.counts.formulae).toBe(3);
    expect(sys.counts.casks).toBe(2);
    expect(sys.counts.taps).toBe(4);
  });

  test("POST /jobs enqueues and returns 202 + jobId", async () => {
    const ctx = await brewCtx();
    const { app } = createApp(ctx, OPTS);
    const res = await app.request("/api/jobs", {
      method: "POST",
      headers: { Authorization: "Bearer t", "Content-Type": "application/json" },
      body: JSON.stringify({ spec: { type: "doctor" } }),
    });
    expect(res.status).toBe(202);
    expect(((await res.json()) as { jobId: string }).jobId).toBeTruthy();
  });

  test("static placeholder served when dist missing", async () => {
    const ctx = createContext({ token: "t", location: null });
    const { app } = createApp(ctx, OPTS);
    const res = await app.request("/");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("brewbar");
  });
});

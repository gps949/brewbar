import { describe, expect, test } from "bun:test";
import { WsHub, type HubDeps, type WsConn } from "../src/ws/hub.ts";
import type { WsServerMsg } from "@brewbar/shared";

function fakeConn() {
  const received: WsServerMsg[] = [];
  const conn: WsConn = { send: (s) => received.push(JSON.parse(s)) };
  return { conn, received };
}

function deps(overrides: Partial<HubDeps> = {}): HubDeps {
  return {
    listJobs: () => [],
    getLog: () => [],
    cancel: () => {},
    retry: () => {},
    ptyInput: () => {},
    ptyResize: () => {},
    ...overrides,
  };
}

describe("WsHub", () => {
  test("attach sends hello and broadcast reaches all conns", () => {
    const hub = new WsHub(deps());
    const a = fakeConn();
    const b = fakeConn();
    hub.attach(a.conn);
    hub.attach(b.conn);
    expect(a.received[0]).toEqual({ type: "hello", jobs: [] });

    hub.broadcast({ type: "outdated-changed", count: 3 });
    expect(a.received).toContainEqual({ type: "outdated-changed", count: 3 });
    expect(b.received).toContainEqual({ type: "outdated-changed", count: 3 });
  });

  test("log frames batch until flush", () => {
    const hub = new WsHub(deps(), 10_000);
    const a = fakeConn();
    hub.attach(a.conn);
    hub.queueLog("j1", [{ tag: "stdout", line: "one" }]);
    hub.queueLog("j1", [{ tag: "stdout", line: "two" }]);
    // not yet flushed
    expect(a.received.find((m) => m.type === "job-log")).toBeUndefined();
    hub.flush();
    const log = a.received.find((m) => m.type === "job-log");
    expect(log).toEqual({ type: "job-log", jobId: "j1", lines: [
      { tag: "stdout", line: "one" },
      { tag: "stdout", line: "two" },
    ] });
  });

  test("subscribe backfills the job log to the requester", () => {
    const hub = new WsHub(deps({ getLog: () => [{ tag: "stdout", line: "backfill" }] }));
    const a = fakeConn();
    hub.attach(a.conn);
    hub.handle({ type: "subscribe", jobId: "j1" }, a.conn);
    expect(a.received).toContainEqual({ type: "job-log", jobId: "j1", lines: [{ tag: "stdout", line: "backfill" }] });
  });

  test("routes cancel/pty-input to deps", () => {
    let cancelled = "";
    let ptyData = "";
    const hub = new WsHub(deps({ cancel: (id) => (cancelled = id), ptyInput: (_id, d) => (ptyData = d) }));
    const a = fakeConn();
    hub.attach(a.conn);
    hub.handle({ type: "cancel", jobId: "x" }, a.conn);
    hub.handle({ type: "pty-input", jobId: "x", data: "pw\n" }, a.conn);
    expect(cancelled).toBe("x");
    expect(ptyData).toBe("pw\n");
  });

  test("detach removes the conn", () => {
    const hub = new WsHub(deps());
    const a = fakeConn();
    hub.attach(a.conn);
    expect(hub.size).toBe(1);
    hub.detach(a.conn);
    expect(hub.size).toBe(0);
  });
});

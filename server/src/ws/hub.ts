import type { Job, LogLine, WsClientMsg, WsServerMsg } from "@brewbar/shared";

/** Transport-agnostic connection (wraps a real WebSocket in bootstrap). */
export interface WsConn {
  send(data: string): void;
}

export interface HubDeps {
  listJobs(): Job[];
  getLog(jobId: string): LogLine[];
  cancel(jobId: string): void;
  retry(jobId: string): void;
  ptyInput(jobId: string, data: string): void;
  ptyResize(jobId: string, cols: number, rows: number): void;
}

/**
 * Fan-out hub for /ws/events. Batches log frames so a noisy install doesn't
 * flood the socket, and routes client messages (cancel/retry/pty) to the runner.
 */
export class WsHub {
  private conns = new Set<WsConn>();
  private batch = new Map<string, LogLine[]>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly deps: HubDeps,
    private readonly flushMs = 30,
  ) {}

  get size(): number {
    return this.conns.size;
  }

  attach(conn: WsConn): void {
    this.conns.add(conn);
    this.sendTo(conn, { type: "hello", jobs: this.deps.listJobs() });
  }

  detach(conn: WsConn): void {
    this.conns.delete(conn);
  }

  private sendTo(conn: WsConn, msg: WsServerMsg): void {
    conn.send(JSON.stringify(msg));
  }

  broadcast(msg: WsServerMsg): void {
    const s = JSON.stringify(msg);
    for (const c of this.conns) c.send(s);
  }

  queueLog(jobId: string, lines: LogLine[]): void {
    const arr = this.batch.get(jobId) ?? [];
    arr.push(...lines);
    this.batch.set(jobId, arr);
    if (!this.timer) this.timer = setTimeout(() => this.flush(), this.flushMs);
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    for (const [jobId, lines] of this.batch) {
      if (lines.length) this.broadcast({ type: "job-log", jobId, lines });
    }
    this.batch.clear();
  }

  handle(msg: WsClientMsg, conn: WsConn): void {
    switch (msg.type) {
      case "subscribe": {
        const log = this.deps.getLog(msg.jobId);
        if (log.length) this.sendTo(conn, { type: "job-log", jobId: msg.jobId, lines: log });
        break;
      }
      case "cancel":
        this.deps.cancel(msg.jobId);
        break;
      case "retry":
        this.deps.retry(msg.jobId);
        break;
      case "pty-input":
        this.deps.ptyInput(msg.jobId, msg.data);
        break;
      case "pty-resize":
        this.deps.ptyResize(msg.jobId, msg.cols, msg.rows);
        break;
    }
  }
}

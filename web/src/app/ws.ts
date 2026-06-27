import { NON_BREW_PROVIDERS, type WsClientMsg, type WsServerMsg } from "@brewbar/shared";
import { getToken } from "@/lib/token.ts";
import { queryClient, AFFECTS_TO_QUERY } from "./queryClient.ts";
import { useLogStore } from "@/store/logStore.ts";
import { useQueueStore } from "@/store/queueStore.ts";
import { useUiStore } from "@/store/uiStore.ts";
import { translate } from "@/i18n/index.ts";

type Listener = (connected: boolean) => void;

function notifyDone(jobId: string, status: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const job = useQueueStore.getState().jobs.find((j) => j.id === jobId);
  const locale = useUiStore.getState().locale;
  const icon = status === "succeeded" ? "✅" : status === "cancelled" ? "🚫" : "❌";
  try {
    new Notification(`brewbar ${icon} ${translate(locale, `jobStatus.${status}`)}`, {
      body: job?.label ?? translate(locale, "console.jobFinished"),
    });
  } catch {
    /* ignore */
  }
}

class WsClient {
  private ws: WebSocket | null = null;
  private backoff = 500;
  private listeners = new Set<Listener>();
  private started = false;

  start() {
    if (this.started) return;
    this.started = true;
    this.connect();
  }

  onStatus(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(connected: boolean) {
    for (const fn of this.listeners) fn(connected);
  }

  private connect() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const url = `${proto}://${location.host}/ws/events?token=${encodeURIComponent(getToken())}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.backoff = 500;
      this.emit(true);
      // On (re)connect, refetch everything — WS is the freshness signal.
      queryClient.invalidateQueries();
    };
    ws.onclose = () => {
      this.emit(false);
      this.ws = null;
      setTimeout(() => this.connect(), this.backoff);
      this.backoff = Math.min(this.backoff * 2, 10_000);
    };
    ws.onerror = () => ws.close();
    ws.onmessage = (ev) => {
      try {
        this.handle(JSON.parse(ev.data) as WsServerMsg);
      } catch {
        /* ignore */
      }
    };
  }

  private handle(msg: WsServerMsg) {
    const log = useLogStore.getState();
    const queue = useQueueStore.getState();
    switch (msg.type) {
      case "hello":
        queue.setJobs(msg.jobs);
        break;
      case "queue-update":
        queue.setJobs(msg.jobs);
        break;
      case "job-status":
        queue.patchStatus(msg.jobId, msg.status);
        break;
      case "job-log":
        for (const l of msg.lines) {
          const text = l.tag === "stderr" ? `\x1b[33m${l.line}\x1b[0m\r\n` : `${l.line}\r\n`;
          log.append(msg.jobId, text);
        }
        break;
      case "pty-data":
        log.append(msg.jobId, msg.data);
        break;
      case "job-done": {
        const color = msg.status === "succeeded" ? 32 : msg.status === "cancelled" ? 33 : 31;
        log.append(msg.jobId, `\r\n\x1b[${color}m— job ${msg.status} —\x1b[0m\r\n`);
        const keys = new Set<string>();
        for (const a of msg.affects) {
          for (const k of AFFECTS_TO_QUERY[a] ?? []) keys.add(k);
          // Any non-brew provider id invalidates its package list, cached
          // update-scan, and cached size-scan (query keys are [name, provider];
          // a 1-element prefix matches every provider).
          if ((NON_BREW_PROVIDERS as readonly string[]).includes(a)) {
            keys.add("packages");
            keys.add("pm-outdated-cached");
            keys.add("scan-sizes-cached");
          }
        }
        for (const k of keys) void queryClient.invalidateQueries({ queryKey: [k] });
        notifyDone(msg.jobId, msg.status);
        break;
      }
      case "outdated-changed":
        void queryClient.invalidateQueries({ queryKey: ["updates"] });
        break;
      case "brew-lock":
        // surfaced by a toast elsewhere; ignore here
        break;
    }
  }

  send(msg: WsClientMsg) {
    this.ws?.send(JSON.stringify(msg));
  }
}

export const wsClient = new WsClient();

// WebSocket message protocol for /ws/events.

import type { Job, JobStatus, LogLine } from "./jobs.ts";

// server -> client
export type WsServerMsg =
  | { type: "hello"; jobs: Job[] }
  | { type: "job-log"; jobId: string; lines: LogLine[] }
  | { type: "job-status"; jobId: string; status: JobStatus }
  | { type: "job-done"; jobId: string; status: JobStatus; affects: string[] }
  | { type: "queue-update"; jobs: Job[] }
  | { type: "pty-data"; jobId: string; data: string }
  | { type: "brew-lock"; message: string }
  | { type: "outdated-changed"; count: number };

// client -> server
export type WsClientMsg =
  | { type: "subscribe"; jobId: string }
  | { type: "cancel"; jobId: string }
  | { type: "retry"; jobId: string }
  | { type: "pty-input"; jobId: string; data: string }
  | { type: "pty-resize"; jobId: string; cols: number; rows: number };

/** Cache keys that read endpoints / queries are tagged with. */
export const CACHE_KEYS = [
  "installed",
  "outdated",
  "services",
  "taps",
  "config",
  "cache",
  "catalog",
] as const;
export type CacheKey = (typeof CACHE_KEYS)[number];

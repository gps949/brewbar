// Job model shared between server and web.

import type { CommandSpec } from "./commands.ts";
import type { GenericAction, NonBrewProvider } from "./providers.ts";

/** What a job was asked to do — enough to rebuild it for retry. */
export type JobRequest =
  | { provider: "brew"; spec: CommandSpec }
  | { provider: NonBrewProvider; action: GenericAction; ids?: string[] };

export type JobStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

export type LogTag = "stdout" | "stderr" | "system";

export interface LogLine {
  tag: LogTag;
  line: string;
}

export interface Job {
  id: string;
  request: JobRequest;
  providerId: string;
  label: string; // short human title e.g. "Install fd"
  cmdPreview: string;
  /** Executable to spawn (brew/npm/cargo/... absolute path). */
  bin: string;
  argv: string[];
  status: JobStatus;
  needsPty: boolean;
  sudo: boolean;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  exitCode: number | null;
  signalCode: string | null;
  /** Which read caches to invalidate when this job finishes. */
  affects: string[];
}

/** Compact form sent to the web for queue rendering (no log buffer). */
export type JobSummary = Omit<Job, never>;

/** A persisted history record (survives restarts). */
export interface HistoryRow {
  id: string;
  label: string;
  provider: string;
  preview: string;
  status: JobStatus;
  startedAt: number | null;
  endedAt: number | null;
  exitCode: number | null;
}

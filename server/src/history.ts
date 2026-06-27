import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { HistoryRow, Job } from "@brewbar/shared";

/** Persists finished jobs to SQLite so history survives restarts. */
export class HistoryStore {
  private db: Database;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path, { create: true });
    this.db.run(`
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        provider TEXT NOT NULL,
        preview TEXT NOT NULL,
        status TEXT NOT NULL,
        startedAt INTEGER,
        endedAt INTEGER,
        exitCode INTEGER
      )
    `);
  }

  record(job: Job): void {
    this.db
      .query(
        `INSERT OR REPLACE INTO jobs (id, label, provider, preview, status, startedAt, endedAt, exitCode)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(job.id, job.label, job.providerId, job.cmdPreview, job.status, job.startedAt, job.endedAt, job.exitCode);
  }

  recent(limit = 200): HistoryRow[] {
    return this.db
      .query(`SELECT * FROM jobs ORDER BY COALESCE(endedAt, startedAt, 0) DESC LIMIT ?`)
      .all(limit) as HistoryRow[];
  }

  clear(): void {
    this.db.run(`DELETE FROM jobs`);
  }
}

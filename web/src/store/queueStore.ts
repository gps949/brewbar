import { create } from "zustand";
import type { Job, JobStatus } from "@brewbar/shared";

interface QueueState {
  jobs: Job[];
  setJobs: (jobs: Job[]) => void;
  upsert: (job: Job) => void;
  patchStatus: (jobId: string, status: JobStatus) => void;
}

export const useQueueStore = create<QueueState>((set) => ({
  jobs: [],
  setJobs: (jobs) => set({ jobs }),
  upsert: (job) =>
    set((s) => {
      const idx = s.jobs.findIndex((j) => j.id === job.id);
      if (idx === -1) return { jobs: [job, ...s.jobs] };
      const next = [...s.jobs];
      next[idx] = job;
      return { jobs: next };
    }),
  patchStatus: (jobId, status) =>
    set((s) => ({
      jobs: s.jobs.map((j) => (j.id === jobId ? { ...j, status } : j)),
    })),
}));

export const activeCount = (jobs: Job[]) =>
  jobs.filter((j) => j.status === "queued" || j.status === "running").length;

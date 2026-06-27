import { create } from "zustand";

interface LogState {
  /** Append-only terminal chunks per job (raw text incl. line breaks). */
  chunks: Record<string, string[]>;
  append: (jobId: string, text: string) => void;
  reset: (jobId: string) => void;
}

export const useLogStore = create<LogState>((set) => ({
  chunks: {},
  append: (jobId, text) =>
    set((s) => {
      const existing = s.chunks[jobId] ?? [];
      return { chunks: { ...s.chunks, [jobId]: [...existing, text] } };
    }),
  reset: (jobId) =>
    set((s) => ({ chunks: { ...s.chunks, [jobId]: [] } })),
}));

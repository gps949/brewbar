import { create } from "zustand";
import type { JobRequest } from "@brewbar/shared";
import { toRequest, type SpecOrRequest } from "@/lib/request.ts";

interface PendingCommand {
  request: JobRequest;
  label: string;
}

interface CommandState {
  pending: PendingCommand | null;
  /** Open the command-preview dialog (accepts a brew spec or a full request). */
  open: (x: SpecOrRequest, label: string) => void;
  close: () => void;
}

export const useCommandStore = create<CommandState>((set) => ({
  pending: null,
  open: (x, label) => set({ pending: { request: toRequest(x), label } }),
  close: () => set({ pending: null }),
}));

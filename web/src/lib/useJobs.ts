import { api } from "./api.ts";
import { toRequest, type SpecOrRequest } from "./request.ts";
import { useUiStore } from "@/store/uiStore.ts";

/** Submit a job (brew spec or generic request) and focus the console on it. */
export function useSubmitJob() {
  const focusJob = useUiStore((s) => s.focusJob);
  return async (x: SpecOrRequest, opts?: { label?: string; dryRun?: boolean }) => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      void Notification.requestPermission().catch(() => {});
    }
    const { jobId } = await api.submit(toRequest(x), opts);
    focusJob(jobId);
    return jobId;
  };
}

import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

/** Map a server cache key (from a job's `affects`) to a query key prefix. */
export const AFFECTS_TO_QUERY: Record<string, string[]> = {
  installed: ["packages", "scan-sizes-cached"],
  outdated: ["updates", "packages"],
  services: ["services"],
  taps: ["taps"],
  config: ["system"],
  cache: ["system", "cleanup-preview"],
  catalog: ["discover"],
};

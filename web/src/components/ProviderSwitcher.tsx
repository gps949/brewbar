import { useQuery } from "@tanstack/react-query";
import type { ProviderId, ProviderMeta } from "@brewbar/shared";
import { api } from "@/lib/api.ts";
import { useUiStore } from "@/store/uiStore.ts";
import { useProviderText } from "@/i18n/index.ts";
import { cn } from "@/lib/utils.ts";

const ICON: Record<ProviderId, string> = {
  brew: "🍺",
  npm: "📦",
  pip: "🐍",
  cargo: "🦀",
  go: "🐹",
  bun: "🥟",
  pnpm: "🧶",
  gem: "💎",
};

export function useProviders() {
  return useQuery({ queryKey: ["providers"], queryFn: api.providers, staleTime: 5 * 60_000 });
}

export function ProviderSwitcher() {
  const { data } = useProviders();
  const pt = useProviderText();
  const provider = useUiStore((s) => s.provider);
  const setProvider = useUiStore((s) => s.setProvider);
  const available = (data ?? []).filter((p: ProviderMeta) => p.available);
  if (available.length <= 1) return null;

  return (
    // Even grid (not flex-wrap + flex-1, which stretches a lone wrapped item to
    // full width). 4 columns → tidy rows regardless of how many managers exist.
    <div className="grid grid-cols-4 gap-1 rounded-lg bg-muted/60 p-1">
      {available.map((p) => (
        <button
          key={p.id}
          onClick={() => setProvider(p.id)}
          title={pt.scope(p.id, p.scope)}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
            provider === p.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span>{ICON[p.id]}</span>
          <span>{p.id}</span>
        </button>
      ))}
    </div>
  );
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2, GitBranch } from "lucide-react";
import { api } from "@/lib/api.ts";
import { PageHeader } from "./_shared.tsx";
import { Loading, EmptyState, Input } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useCommandStore } from "@/store/commandStore.ts";
import { useT } from "@/i18n/index.ts";

export function Taps() {
  const t = useT();
  const openCmd = useCommandStore((s) => s.open);
  const { data, isLoading } = useQuery({ queryKey: ["taps"], queryFn: api.taps });
  const [repo, setRepo] = useState("");

  if (isLoading) return <Loading />;
  const taps = data ?? [];
  const valid = /^[\w-]+\/[\w-]+$/.test(repo.trim());

  return (
    <div>
      <PageHeader title={t("nav.taps")} subtitle={`${taps.length} ${t("taps.tapsSuffix")}`} />
      <div className="mb-4 space-y-2 rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
        <p>{t("taps.intro")}</p>
        <p className="text-xs">{t("taps.otherManagers")}</p>
      </div>
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) openCmd({ type: "tap", repo: repo.trim() }, `${t("cmd.tap")} ${repo.trim()}`);
        }}
      >
        <Input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/repo" className="max-w-xs font-mono" />
        <Button type="submit" disabled={!valid}>
          <Plus /> {t("taps.add")}
        </Button>
      </form>

      {taps.length === 0 ? (
        <EmptyState title={t("common.empty")} hint={t("taps.emptyHint")} icon={<GitBranch className="size-6" />} />
      ) : (
        <div className="divide-y rounded-lg border">
          {taps.map((tap) => (
            <div key={tap.name} className="flex items-center gap-3 px-3 py-2.5 hover:bg-accent/30">
              <GitBranch className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-mono text-sm">{tap.name}</span>
              <Button
                size="icon"
                variant="ghost"
                className="ml-auto shrink-0"
                title={`${t("taps.untapTitle")} ${tap.name}`}
                onClick={() => openCmd({ type: "untap", repo: tap.name }, `${t("cmd.untap")} ${tap.name}`)}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

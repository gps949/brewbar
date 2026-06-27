import { useQuery, useMutation } from "@tanstack/react-query";
import { api, type AppSettings } from "@/lib/api.ts";
import { PageHeader } from "./_shared.tsx";
import { Card, CardContent, CardHeader, CardTitle, Switch, Select } from "@/components/ui/primitives.tsx";
import { useUiStore, type Theme, type Locale } from "@/store/uiStore.ts";
import { queryClient } from "@/app/queryClient.ts";
import { useT } from "@/i18n/index.ts";

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

export function Settings() {
  const t = useT();
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const locale = useUiStore((s) => s.locale);
  const setLocale = useUiStore((s) => s.setLocale);

  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  const { data: system } = useQuery({ queryKey: ["system"], queryFn: api.system });
  const save = useMutation({
    mutationFn: (patch: Partial<AppSettings>) => api.saveSettings(patch),
    onSuccess: (next) => queryClient.setQueryData(["settings"], next),
  });

  return (
    <div className="max-w-2xl space-y-4">
      <PageHeader title={t("nav.settings")} />

      <Card>
        <CardHeader>
          <CardTitle>{t("settings.appearance")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Row label={t("settings.theme")}>
            <Select
              value={theme}
              onChange={(v) => setTheme(v as Theme)}
              options={[
                { value: "system", label: t("settings.themeSystem") },
                { value: "light", label: t("settings.themeLight") },
                { value: "dark", label: t("settings.themeDark") },
              ]}
            />
          </Row>
          <Row label={t("settings.language")}>
            <Select
              value={locale}
              onChange={(v) => setLocale(v as Locale)}
              options={[
                { value: "en", label: "English" },
                { value: "zh", label: "简体中文" },
              ]}
            />
          </Row>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("settings.homebrewBehavior")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Row label={t("settings.greedyDefault")} hint={t("settings.greedyDefaultHint")}>
            <Switch checked={settings?.greedyDefault ?? false} onChange={(v) => save.mutate({ greedyDefault: v })} />
          </Row>
          <Row label={t("settings.dependentsCheck")}>
            <Switch checked={settings?.dependentsCheck ?? false} onChange={(v) => save.mutate({ dependentsCheck: v })} />
          </Row>
          <Row label={t("settings.analytics")} hint={t("settings.analyticsHint")}>
            <Switch checked={settings?.analytics ?? false} onChange={(v) => save.mutate({ analytics: v })} />
          </Row>
        </CardContent>
      </Card>

      {system?.brewFound && (
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.diagnostics")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 break-all font-mono text-xs text-muted-foreground">
            <div>Homebrew {system.config.HOMEBREW_VERSION}</div>
            <div>prefix: {system.prefix}</div>
            <div>arch: {system.arch}</div>
            <div>macOS: {system.config.macOS}</div>
            <div>cache: {system.cacheRoot}</div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

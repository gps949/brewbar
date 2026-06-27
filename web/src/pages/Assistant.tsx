import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { HardDrive, ShieldAlert, ArrowUpCircle, Send, Save, Check, X } from "lucide-react";
import type { AiAnalysisKind, AiProtocol } from "@brewbar/shared";
import { api, ApiError } from "@/lib/api.ts";
import { queryClient } from "@/app/queryClient.ts";
import { PageHeader } from "./_shared.tsx";
import { Card, CardContent, CardHeader, CardTitle, Badge, Input, Select, Spinner } from "@/components/ui/primitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { useT } from "@/i18n/index.ts";

interface Preset {
  label: string;
  protocol: AiProtocol;
  baseURL: string;
  model: string;
}

// label -> {protocol, baseURL, model}. All but Anthropic speak the OpenAI protocol.
const PRESETS: Preset[] = [
  { label: "OpenAI", protocol: "openai", baseURL: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { label: "Anthropic (Claude)", protocol: "anthropic", baseURL: "https://api.anthropic.com", model: "claude-opus-4-8" },
  { label: "DeepSeek", protocol: "openai", baseURL: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  { label: "Zhipu GLM", protocol: "openai", baseURL: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-plus" },
  { label: "Moonshot Kimi", protocol: "openai", baseURL: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k" },
  { label: "xAI Grok", protocol: "openai", baseURL: "https://api.x.ai/v1", model: "grok-2-latest" },
  {
    label: "Google Gemini",
    protocol: "openai",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.0-flash",
  },
];

type AnalyzeMode = "disk" | "security" | "updates" | "freeform";

function errMessage(e: unknown): string {
  if (e instanceof ApiError) return e.code ? `${e.code} (${e.status})` : e.message;
  return e instanceof Error ? e.message : String(e);
}

export function Assistant() {
  const t = useT();
  const { data: config } = useQuery({ queryKey: ["ai-config"], queryFn: api.aiConfig });

  const [protocol, setProtocol] = useState<AiProtocol>("openai");
  const [baseURL, setBaseURL] = useState("https://api.openai.com/v1");
  const [model, setModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [question, setQuestion] = useState("");

  // Sync the form with the persisted config whenever it (re)loads.
  useEffect(() => {
    if (!config) return;
    setProtocol(config.protocol);
    setBaseURL(config.baseURL);
    setModel(config.model);
  }, [config]);

  const save = useMutation({
    mutationFn: () => api.saveAiConfig({ protocol, baseURL, model, apiKey: apiKey || undefined }),
    onSuccess: () => {
      setApiKey("");
      void queryClient.invalidateQueries({ queryKey: ["ai-config"] });
    },
  });

  const test = useMutation({ mutationFn: () => api.aiTest() });

  // Streaming analysis: tokens append to `output` live.
  const [output, setOutput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  async function runAnalyze(mode: AnalyzeMode) {
    setOutput("");
    setAnalyzeError(null);
    setStreaming(true);
    try {
      let body: { kind: AiAnalysisKind; context: unknown; question?: string };
      if (mode === "disk") {
        const disk = await api.disk();
        body = { kind: "disk", context: disk.entries.slice(0, 20) };
      } else if (mode === "security") {
        const scan = await api.cve("npm");
        body = { kind: "security", context: scan.findings };
      } else if (mode === "updates") {
        const updates = await api.updates();
        body = { kind: "version", context: updates };
      } else {
        const pkgs = await api.packages();
        const summary = pkgs
          .slice(0, 100)
          .map((p) => ({ name: p.displayName, version: p.installedVersion, latest: p.latestVersion }));
        body = { kind: "freeform", context: summary, question };
      }
      await api.aiAnalyzeStream(body, (chunk) => setOutput((prev) => prev + chunk));
    } catch (e) {
      setAnalyzeError(errMessage(e));
    } finally {
      setStreaming(false);
    }
  }

  const currentPreset =
    PRESETS.find((p) => p.protocol === protocol && p.baseURL === baseURL && p.model === model)?.label ?? "custom";

  const presetOptions = [...PRESETS.map((p) => ({ value: p.label, label: p.label })), { value: "custom", label: t("assistant.custom") }];

  function applyPreset(label: string) {
    const p = PRESETS.find((x) => x.label === label);
    if (!p) return;
    setProtocol(p.protocol);
    setBaseURL(p.baseURL);
    setModel(p.model);
  }

  const ready = !!config?.configured;

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title={t("nav.assistant")} subtitle={t("assistant.subtitle")} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {t("assistant.provider")}
            {ready ? (
              <Badge variant="success">{t("assistant.configured")}</Badge>
            ) : (
              <Badge variant="muted">{t("assistant.notConfigured")}</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">{t("assistant.preset")}</span>
              <Select
                className="w-full"
                value={currentPreset}
                onChange={(v) => v !== "custom" && applyPreset(v)}
                options={presetOptions}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">{t("assistant.protocol")}</span>
              <Select
                className="w-full"
                value={protocol}
                onChange={(v) => setProtocol(v as AiProtocol)}
                options={[
                  { value: "openai", label: t("assistant.openaiCompatible") },
                  { value: "anthropic", label: "Anthropic" },
                ]}
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">{t("assistant.baseUrl")}</span>
            <Input value={baseURL} onChange={(e) => setBaseURL(e.target.value)} placeholder="https://api.openai.com/v1" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">{t("assistant.model")}</span>
            <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="gpt-4o-mini" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">{t("assistant.apiKey")}</span>
            <Input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={t("assistant.apiKeyPlaceholder")}
              autoComplete="off"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? <Spinner /> : <Save />} {t("assistant.save")}
            </Button>
            <Button variant="outline" onClick={() => test.mutate()} disabled={test.isPending}>
              {test.isPending ? <Spinner /> : null} {t("assistant.test")}
            </Button>
            {test.data?.ok && (
              <span className="flex items-center gap-1 text-sm text-success">
                <Check className="size-4" /> {t("assistant.ok")}
              </span>
            )}
            {test.data && !test.data.ok && (
              <span className="flex min-w-0 items-center gap-1 break-words text-sm text-destructive">
                <X className="size-4 shrink-0" /> {test.data.error}
              </span>
            )}
            {test.isError && (
              <span className="flex min-w-0 items-center gap-1 break-words text-sm text-destructive">
                <X className="size-4 shrink-0" /> {errMessage(test.error)}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("assistant.analyze")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={!ready || streaming} onClick={() => void runAnalyze("disk")}>
              <HardDrive /> {t("assistant.disk")}
            </Button>
            <Button variant="outline" disabled={!ready || streaming} onClick={() => void runAnalyze("security")}>
              <ShieldAlert /> {t("assistant.securityNpm")}
            </Button>
            <Button variant="outline" disabled={!ready || streaming} onClick={() => void runAnalyze("updates")}>
              <ArrowUpCircle /> {t("nav.updates")}
            </Button>
          </div>
          <div className="flex gap-2">
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t("assistant.askPlaceholder")}
              onKeyDown={(e) => {
                if (e.key === "Enter" && ready && !streaming) void runAnalyze("freeform");
              }}
            />
            <Button disabled={!ready || streaming} onClick={() => void runAnalyze("freeform")}>
              <Send /> {t("assistant.ask")}
            </Button>
          </div>
          {!ready && (
            <p className="text-xs text-muted-foreground">{t("assistant.configureHint")}</p>
          )}

          {analyzeError ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {analyzeError}
            </div>
          ) : output || streaming ? (
            <div className="max-h-[28rem] overflow-y-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-sm leading-relaxed">
              {output}
              {streaming && <span className="ml-0.5 inline-block animate-pulse">▋</span>}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

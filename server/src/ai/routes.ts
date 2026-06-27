import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { AppContext } from "../context.ts";
import type { AiAnalysisKind, AiConfigPublic } from "@brewbar/shared";
import { DEFAULT_AI_CONFIG, loadAiConfig, saveAiConfig, type AiConfig } from "./config.ts";
import { callLLM, callLLMStream } from "./client.ts";
import { buildPrompt } from "./prompts.ts";

/** Public view of the config — never leaks the API key. */
function toPublic(cfg: AiConfig | null): AiConfigPublic {
  const base = cfg ?? DEFAULT_AI_CONFIG;
  return {
    configured: !!cfg && cfg.apiKey.length > 0,
    protocol: base.protocol,
    baseURL: base.baseURL,
    model: base.model,
  };
}

/** AI assistant configuration + analysis endpoints. */
export function aiRoutes(_ctx: AppContext): Hono {
  const r = new Hono();

  r.get("/ai/config", (c) => c.json(toPublic(loadAiConfig())));

  r.put("/ai/config", async (c) => {
    const body = (await c.req.json()) as Partial<AiConfig>;
    const saved = saveAiConfig({
      protocol: body.protocol,
      baseURL: body.baseURL,
      model: body.model,
      apiKey: body.apiKey,
    });
    return c.json(toPublic(saved));
  });

  r.post("/ai/test", async (c) => {
    const cfg = loadAiConfig();
    if (!cfg || !cfg.apiKey) return c.json({ ok: false, error: "not-configured" });
    try {
      await callLLM(cfg, { system: "Reply with exactly: OK", user: "ping" });
      return c.json({ ok: true });
    } catch (e) {
      return c.json({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  });

  r.post("/ai/analyze", async (c) => {
    const cfg = loadAiConfig();
    if (!cfg || !cfg.apiKey) return c.json({ error: "not-configured" }, 400);
    const body = (await c.req.json()) as { kind: AiAnalysisKind; context: unknown; question?: string };
    try {
      const text = await callLLM(cfg, buildPrompt(body.kind, body.context, body.question));
      return c.json({ text });
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 502);
    }
  });

  // Streaming analysis — Server-Sent Events, one `{text}` chunk per token.
  r.post("/ai/analyze/stream", async (c) => {
    const cfg = loadAiConfig();
    if (!cfg || !cfg.apiKey) return c.json({ error: "not-configured" }, 400);
    const body = (await c.req.json()) as { kind: AiAnalysisKind; context: unknown; question?: string };
    const prompt = buildPrompt(body.kind, body.context, body.question);
    return streamSSE(c, async (stream) => {
      try {
        await callLLMStream(cfg, prompt, async (text) => {
          await stream.writeSSE({ data: JSON.stringify({ text }) });
        });
        await stream.writeSSE({ data: JSON.stringify({ done: true }) });
      } catch (e) {
        await stream.writeSSE({ data: JSON.stringify({ error: e instanceof Error ? e.message : String(e) }) });
      }
    });
  });

  return r;
}

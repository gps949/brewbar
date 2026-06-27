import type { AiConfig } from "./config.ts";

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export interface LlmMessage {
  system: string;
  user: string;
}

/**
 * Call an LLM over one of two raw protocols (deliberately SDK-free so any
 * Anthropic- or OpenAI-compatible endpoint works). Returns the reply text.
 */
export async function callLLM(
  cfg: AiConfig,
  msg: LlmMessage,
  fetchFn: FetchFn = fetch,
): Promise<string> {
  if (cfg.protocol === "anthropic") {
    const baseURL = cfg.baseURL || "https://api.anthropic.com";
    const res = await fetchFn(`${baseURL}/v1/messages`, {
      method: "POST",
      headers: {
        "x-api-key": cfg.apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: 1024,
        system: msg.system,
        messages: [{ role: "user", content: msg.user }],
      }),
    });
    if (!res.ok) throw new Error(`anthropic ${res.status}: ${(await res.text()).slice(0, 500)}`);
    const data = (await res.json()) as { content?: Array<{ type?: string; text?: string }> };
    return (data.content ?? [])
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("");
  }

  // openai-compatible
  const baseURL = cfg.baseURL || "https://api.openai.com/v1";
  const res = await fetchFn(`${baseURL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: 1024,
      messages: [
        { role: "system", content: msg.system },
        { role: "user", content: msg.user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`openai ${res.status}: ${(await res.text()).slice(0, 500)}`);
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return data.choices?.[0]?.message?.content ?? "";
}

/** Extract the incremental text from one parsed SSE `data:` payload. */
function deltaText(protocol: AiConfig["protocol"], obj: unknown): string | null {
  const o = obj as Record<string, unknown>;
  if (protocol === "anthropic") {
    if (o.type === "content_block_delta") {
      const d = o.delta as { type?: string; text?: string } | undefined;
      if (d?.type === "text_delta") return d.text ?? "";
    }
    return null;
  }
  const choices = o.choices as Array<{ delta?: { content?: string } }> | undefined;
  return choices?.[0]?.delta?.content ?? null;
}

/**
 * Streaming variant of {@link callLLM}: opens the upstream with `stream: true`
 * and invokes `onDelta` for each text chunk. Works for both protocols.
 */
export async function callLLMStream(
  cfg: AiConfig,
  msg: LlmMessage,
  onDelta: (text: string) => void | Promise<void>,
  fetchFn: FetchFn = fetch,
): Promise<void> {
  const anthropic = cfg.protocol === "anthropic";
  const url = anthropic
    ? `${cfg.baseURL || "https://api.anthropic.com"}/v1/messages`
    : `${cfg.baseURL || "https://api.openai.com/v1"}/chat/completions`;
  const headers: Record<string, string> = anthropic
    ? { "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" }
    : { Authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json" };
  const body = anthropic
    ? { model: cfg.model, max_tokens: 1024, stream: true, system: msg.system, messages: [{ role: "user", content: msg.user }] }
    : {
        model: cfg.model,
        max_tokens: 1024,
        stream: true,
        messages: [
          { role: "system", content: msg.system },
          { role: "user", content: msg.user },
        ],
      };

  const res = await fetchFn(url, { method: "POST", headers, body: JSON.stringify(body) });
  if (!res.ok || !res.body) {
    throw new Error(`${cfg.protocol} ${res.status}: ${(await res.text()).slice(0, 500)}`);
  }

  // Read the SSE stream line-by-line, awaiting onDelta as each chunk arrives.
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const handleLine = async (line: string) => {
    const m = line.match(/^data:\s?(.*)$/);
    if (!m) return;
    const payload = m[1]!.trim();
    if (!payload || payload === "[DONE]") return;
    try {
      const text = deltaText(cfg.protocol, JSON.parse(payload));
      if (text) await onDelta(text);
    } catch {
      /* ignore keep-alives / non-JSON lines */
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, idx).replace(/\r$/, "");
      buffer = buffer.slice(idx + 1);
      await handleLine(line);
    }
  }
  if (buffer.trim()) await handleLine(buffer.trim());
}

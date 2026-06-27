import { describe, expect, test } from "bun:test";
import { buildPrompt } from "../src/ai/prompts.ts";
import { callLLM, callLLMStream, type FetchFn } from "../src/ai/client.ts";
import type { AiConfig } from "../src/ai/config.ts";

/** Build a streamed text/event-stream Response from raw SSE chunks. */
function sseResponse(chunks: string[]): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const ch of chunks) c.enqueue(enc.encode(ch));
      c.close();
    },
  });
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

describe("buildPrompt", () => {
  test("disk: includes the disk instruction and embeds the context", () => {
    const ctx = [{ name: "node", bytes: 123 }];
    const { system, user } = buildPrompt("disk", ctx);
    expect(system).toContain("concise assistant inside brewbar");
    expect(user).toContain("largest installed packages by disk usage");
    expect(user).toContain(JSON.stringify(ctx));
  });

  test("security: includes the CVE instruction and embeds the context", () => {
    const ctx = { findings: [{ packageId: "lodash" }] };
    const { user } = buildPrompt("security", ctx);
    expect(user).toContain("known CVE findings");
    expect(user).toContain(JSON.stringify(ctx));
  });

  test("freeform: uses the user's question with the context as background", () => {
    const ctx = { a: 1 };
    const { user } = buildPrompt("freeform", ctx, "Which can I remove?");
    expect(user).toContain("Which can I remove?");
    expect(user).toContain(JSON.stringify(ctx));
  });
});

describe("callLLM", () => {
  test("anthropic: concatenates content[].text and sends the right url/headers/body", async () => {
    let captured: { url: string; init?: RequestInit } | null = null;
    const fetchFn: FetchFn = async (url, init) => {
      captured = { url, init };
      return new Response(
        JSON.stringify({
          content: [
            { type: "text", text: "Hello " },
            { type: "text", text: "world" },
            { type: "tool_use", id: "ignored" },
          ],
        }),
        { status: 200 },
      );
    };
    const cfg: AiConfig = {
      protocol: "anthropic",
      baseURL: "https://api.anthropic.com",
      model: "claude-x",
      apiKey: "sk-ant",
    };

    const out = await callLLM(cfg, { system: "sys", user: "usr" }, fetchFn);
    expect(out).toBe("Hello world");

    expect(captured!.url).toBe("https://api.anthropic.com/v1/messages");
    const headers = captured!.init!.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe("sk-ant");
    expect(headers["anthropic-version"]).toBe("2023-06-01");
    const body = JSON.parse(String(captured!.init!.body));
    expect(body.model).toBe("claude-x");
    expect(body.max_tokens).toBe(1024);
    expect(body.system).toBe("sys");
    expect(body.messages).toEqual([{ role: "user", content: "usr" }]);
  });

  test("openai: reads choices[0].message.content and sends the right url/headers/body", async () => {
    let captured: { url: string; init?: RequestInit } | null = null;
    const fetchFn: FetchFn = async (url, init) => {
      captured = { url, init };
      return new Response(JSON.stringify({ choices: [{ message: { content: "Answer." } }] }), { status: 200 });
    };
    const cfg: AiConfig = {
      protocol: "openai",
      baseURL: "https://api.openai.com/v1",
      model: "gpt-4o-mini",
      apiKey: "sk-oai",
    };

    const out = await callLLM(cfg, { system: "sys", user: "usr" }, fetchFn);
    expect(out).toBe("Answer.");

    expect(captured!.url).toBe("https://api.openai.com/v1/chat/completions");
    const headers = captured!.init!.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer sk-oai");
    const body = JSON.parse(String(captured!.init!.body));
    expect(body.model).toBe("gpt-4o-mini");
    expect(body.max_tokens).toBe(1024);
    expect(body.messages).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "usr" },
    ]);
  });

  test("throws on a non-OK HTTP response", async () => {
    const fetchFn: FetchFn = async () => new Response("unauthorized", { status: 401 });
    const cfg: AiConfig = { protocol: "openai", baseURL: "https://api.openai.com/v1", model: "x", apiKey: "k" };
    await expect(callLLM(cfg, { system: "s", user: "u" }, fetchFn)).rejects.toThrow("401");
  });
});

describe("callLLMStream", () => {
  test("anthropic: emits text_delta chunks and sets stream:true", async () => {
    let body: Record<string, unknown> = {};
    const fetchFn: FetchFn = async (_url, init) => {
      body = JSON.parse(String(init!.body));
      return sseResponse([
        'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hel"}}\n\n',
        'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"lo"}}\n\n',
        'data: {"type":"message_stop"}\n\n',
      ]);
    };
    const cfg: AiConfig = { protocol: "anthropic", baseURL: "https://api.anthropic.com", model: "m", apiKey: "k" };
    const chunks: string[] = [];
    await callLLMStream(cfg, { system: "s", user: "u" }, (t) => { chunks.push(t); }, fetchFn);
    expect(chunks.join("")).toBe("Hello");
    expect(body.stream).toBe(true);
  });

  test("openai: emits delta.content chunks and stops at [DONE]", async () => {
    const fetchFn: FetchFn = async () =>
      sseResponse([
        'data: {"choices":[{"delta":{"content":"Wor"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"ld"}}]}\n\n',
        "data: [DONE]\n\n",
      ]);
    const cfg: AiConfig = { protocol: "openai", baseURL: "https://api.openai.com/v1", model: "m", apiKey: "k" };
    const chunks: string[] = [];
    await callLLMStream(cfg, { system: "s", user: "u" }, (t) => { chunks.push(t); }, fetchFn);
    expect(chunks.join("")).toBe("World");
  });

  test("throws on a non-OK streaming response", async () => {
    const fetchFn: FetchFn = async () => new Response("nope", { status: 500 });
    const cfg: AiConfig = { protocol: "openai", baseURL: "x", model: "m", apiKey: "k" };
    await expect(callLLMStream(cfg, { system: "s", user: "u" }, () => {}, fetchFn)).rejects.toThrow("500");
  });
});

import { describe, expect, test } from "bun:test";
import { streamLines, streamFromChunks } from "../src/util/streamLines.ts";

async function collect(chunks: Uint8Array[]): Promise<string[]> {
  const lines: string[] = [];
  await streamLines(streamFromChunks(chunks), (l) => lines.push(l));
  return lines;
}

describe("streamLines", () => {
  test("splits simple newline-delimited lines", async () => {
    const lines = await collect([new TextEncoder().encode("a\nb\nc\n")]);
    expect(lines).toEqual(["a", "b", "c"]);
  });

  test("flushes trailing partial line at EOF", async () => {
    const lines = await collect([new TextEncoder().encode("a\nb\nlast")]);
    expect(lines).toEqual(["a", "b", "last"]);
  });

  test("handles multi-byte UTF-8 split across chunks", async () => {
    // "€" is 3 bytes (E2 82 AC); split it across two chunks.
    const full = new TextEncoder().encode("x€y\n");
    const a = full.slice(0, 2); // "x" + first byte of €
    const b = full.slice(2); // rest
    const lines = await collect([a, b]);
    expect(lines).toEqual(["x€y"]);
  });

  test("strips trailing CR (CRLF)", async () => {
    const lines = await collect([new TextEncoder().encode("a\r\nb\r\n")]);
    expect(lines).toEqual(["a", "b"]);
  });

  test("emits nothing for empty stream", async () => {
    expect(await collect([])).toEqual([]);
  });
});

/**
 * Read a byte stream and invoke `onLine` for each complete `\n`-terminated
 * line. Handles multi-byte UTF-8 chars split across chunks (incremental
 * decode) and flushes any trailing partial line at EOF.
 */
export async function streamLines(
  stream: ReadableStream<Uint8Array>,
  onLine: (line: string) => void,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        let line = buffer.slice(0, idx);
        if (line.endsWith("\r")) line = line.slice(0, -1);
        onLine(line);
        buffer = buffer.slice(idx + 1);
      }
    }
    buffer += decoder.decode(); // flush decoder
    if (buffer.length > 0) {
      if (buffer.endsWith("\r")) buffer = buffer.slice(0, -1);
      onLine(buffer);
    }
  } finally {
    reader.releaseLock();
  }
}

/** Build a ReadableStream<Uint8Array> from byte chunks — handy in tests. */
export function streamFromChunks(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i < chunks.length) {
        controller.enqueue(chunks[i]!);
        i++;
      } else {
        controller.close();
      }
    },
  });
}

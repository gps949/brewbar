import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { useLogStore } from "@/store/logStore.ts";
import { useUiStore } from "@/store/uiStore.ts";
import { wsClient } from "@/app/ws.ts";

/** xterm.js console that renders a job's live output and forwards keystrokes
 *  (incl. sudo password / y-n) back over the WebSocket. */
export function Console() {
  const activeJobId = useUiStore((s) => s.activeJobId);
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const writtenRef = useRef<{ jobId: string | null; count: number }>({ jobId: null, count: 0 });

  // Create the terminal once.
  useEffect(() => {
    if (!containerRef.current) return;
    const term = new Terminal({
      fontFamily: 'var(--font-mono), "SF Mono", Menlo, monospace',
      fontSize: 12,
      cursorBlink: true,
      convertEol: true,
      theme: { background: "#00000000" },
      allowTransparency: true,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(containerRef.current);
    try {
      fit.fit();
    } catch {
      /* container not sized yet */
    }
    term.onData((data) => {
      const jobId = useUiStore.getState().activeJobId;
      if (jobId) wsClient.send({ type: "pty-input", jobId, data });
    });
    termRef.current = term;
    fitRef.current = fit;

    const onResize = () => {
      try {
        fit.fit();
        const jobId = useUiStore.getState().activeJobId;
        if (jobId) wsClient.send({ type: "pty-resize", jobId, cols: term.cols, rows: term.rows });
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      term.dispose();
      termRef.current = null;
    };
  }, []);

  // Stream chunks for the active job; reset when switching jobs.
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    const write = () => {
      const chunks = useLogStore.getState().chunks[activeJobId ?? ""] ?? [];
      const w = writtenRef.current;
      if (w.jobId !== activeJobId) {
        term.reset();
        w.jobId = activeJobId;
        w.count = 0;
        if (activeJobId) wsClient.send({ type: "subscribe", jobId: activeJobId });
      }
      for (let i = w.count; i < chunks.length; i++) term.write(chunks[i]!);
      w.count = chunks.length;
    };
    write();
    const unsub = useLogStore.subscribe(write);
    return unsub;
  }, [activeJobId]);

  return <div ref={containerRef} className="h-full w-full" />;
}

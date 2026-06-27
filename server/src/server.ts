import { Hono } from "hono";
import { upgradeWebSocket, websocket } from "hono/bun";
import type { AppContext } from "./context.ts";
import { authMiddleware, checkToken } from "./auth.ts";
import { readRoutes } from "./routes/read.ts";
import { jobRoutes } from "./routes/jobs.ts";
import { providerRoutes } from "./routes/providers.ts";
import { scanRoutes } from "./routes/scan.ts";
import { aiRoutes } from "./ai/routes.ts";
import type { WsConn } from "./ws/hub.ts";

export interface ServerOptions {
  /** Absolute path to the built web assets (web/dist). */
  webDist: string;
}

function placeholderHtml(): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>brewbar</title></head>
<body style="font-family:system-ui;padding:3rem;max-width:40rem;margin:auto">
<h1>🍺 brewbar</h1>
<p>The API is running, but the web UI hasn't been built yet.</p>
<p>Run <code>bun --cwd web run build</code> (or <code>bun run build</code> from the repo root), then reload.</p>
</body></html>`;
}

export function createApp(ctx: AppContext, opts: ServerOptions) {
  const app = new Hono();

  // Health check — no auth, used by the launcher to know we're up.
  app.get("/api/health", (c) => c.json({ ok: true, brewFound: !!ctx.location }));

  // Everything else under /api requires the session token.
  app.use("/api/*", authMiddleware(ctx.token));
  app.route("/api", readRoutes(ctx));
  app.route("/api", jobRoutes(ctx));
  app.route("/api", providerRoutes(ctx));
  app.route("/api", scanRoutes(ctx));
  app.route("/api", aiRoutes(ctx));

  // WebSocket for live job logs / queue / PTY.
  app.get(
    "/ws/events",
    upgradeWebSocket((c) => {
      const ok = checkToken(ctx.token, c.req.query("token"));
      let conn: WsConn | null = null;
      return {
        onOpen(_evt, ws) {
          if (!ok) {
            ws.close(1008, "unauthorized");
            return;
          }
          conn = { send: (s: string) => ws.send(s) };
          ctx.hub.attach(conn);
        },
        onMessage(evt, _ws) {
          if (!conn) return;
          try {
            ctx.hub.handle(JSON.parse(String(evt.data)), conn);
          } catch {
            /* ignore malformed frames */
          }
        },
        onClose() {
          if (conn) ctx.hub.detach(conn);
        },
      };
    }),
  );

  // Static SPA, served last. Falls back to index.html (client routing) and to
  // a placeholder if the UI hasn't been built yet.
  app.get("/*", async (c) => {
    const pathname = new URL(c.req.url).pathname;
    const rel = pathname === "/" ? "/index.html" : pathname;
    const file = Bun.file(opts.webDist + rel);
    if (await file.exists()) return new Response(file);
    const index = Bun.file(opts.webDist + "/index.html");
    if (await index.exists()) return new Response(index);
    return c.html(placeholderHtml());
  });

  return { app, websocket };
}

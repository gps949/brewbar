import { createContext } from "./context.ts";
import { createApp } from "./server.ts";

const DEFAULT_PORT = 4321;

function arg(name: string): string | undefined {
  const pref = `--${name}=`;
  const hit = Bun.argv.find((a) => a.startsWith(pref));
  return hit?.slice(pref.length);
}
const hasFlag = (name: string) => Bun.argv.includes(`--${name}`);

async function openBrowser(url: string): Promise<void> {
  try {
    Bun.spawn(["open", url]);
  } catch {
    /* non-fatal */
  }
}

function pickPort(preferred: number): number {
  // Try preferred, then scan upward for a free port.
  for (let p = preferred; p < preferred + 20; p++) {
    try {
      const probe = Bun.listen({ hostname: "127.0.0.1", port: p, socket: { data() {} } });
      probe.stop(true);
      return p;
    } catch {
      /* in use, try next */
    }
  }
  return preferred;
}

// In dev, web/dist is two levels up from server/src. When bundled into the npm
// package, the launcher sets BREWBAR_WEB_DIST to the package's own web/dist.
const webDist = process.env.BREWBAR_WEB_DIST ?? `${import.meta.dir}/../../web/dist`;
const historyPath = `${process.env.HOME ?? "."}/.config/brewbar/history.sqlite`;
const ctx = createContext({}, { historyPath });
await ctx.providers.detectAll();
const { app, websocket } = createApp(ctx, { webDist });

const port = arg("port") ? Number(arg("port")) : pickPort(DEFAULT_PORT);

const server = Bun.serve({
  hostname: "127.0.0.1",
  port,
  fetch: app.fetch,
  websocket,
});

const url = `http://127.0.0.1:${server.port}/?token=${ctx.token}`;
console.log(`\n🍺 brewbar running at ${url}`);
if (ctx.location) {
  console.log(`   Homebrew: ${ctx.location.path} (${ctx.location.arch})`);
} else {
  console.log(`   Homebrew not found — onboarding will guide installation.`);
}

if (!hasFlag("no-open")) {
  await openBrowser(url);
}

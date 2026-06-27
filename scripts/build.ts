import { $ } from "bun";

// Build the web app from its own directory (vite root = web/).
const webDir = new URL("../web", import.meta.url).pathname;
await $`bun run build`.cwd(webDir);
console.log("✓ web built → web/dist");

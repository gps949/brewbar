import { $ } from "bun";

const webDir = new URL("../web", import.meta.url).pathname;
await $`bun run test`.cwd(webDir);

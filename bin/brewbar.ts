#!/usr/bin/env bun
// brewbar launcher (npm package entry). Points the bundled server at the
// packaged web build, then starts it. Requires the Bun runtime.
//
// The server module starts listening on import and reads BREWBAR_WEB_DIST, so we
// set the env first and use a dynamic import (ESM static imports are hoisted).
process.env.BREWBAR_WEB_DIST ??= new URL("../web/dist", import.meta.url).pathname;
await import(new URL("../dist/server.js", import.meta.url).href);

import { Hono } from "hono";
import type { AppContext } from "../context.ts";
import type { CommandSpec, JobRequest } from "@brewbar/shared";
import { buildCommand } from "../jobs/commandBuilder.ts";

/** Normalize the request body into a JobRequest (supports legacy {spec}). */
function toRequest(body: { request?: JobRequest; spec?: CommandSpec }): JobRequest | null {
  if (body.request) return body.request;
  if (body.spec) return { provider: "brew", spec: body.spec };
  return null;
}

/** Job submission, control, and command preview — across all providers. */
export function jobRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  // Preview the exact command without running it (differentiator #2).
  r.post("/command/preview", async (c) => {
    const body = (await c.req.json()) as { request?: JobRequest; spec?: CommandSpec };
    const request = toRequest(body);
    if (!request) return c.json({ error: "bad-request" }, 400);
    // brew previews are pure (no brew install needed to show the command).
    if (request.provider === "brew") return c.json(buildCommand(request.spec));
    const resolved = ctx.rebuild(request);
    if (!resolved) return c.json({ error: "provider-unavailable" }, 503);
    return c.json(resolved.built);
  });

  // Submit a job (optionally a dry-run).
  r.post("/jobs", async (c) => {
    const body = (await c.req.json()) as {
      request?: JobRequest;
      spec?: CommandSpec;
      label?: string;
      dryRun?: boolean;
    };
    const request = toRequest(body);
    if (!request) return c.json({ error: "bad-request" }, 400);
    const job = ctx.runner.submit(request, { label: body.label, dryRun: body.dryRun });
    if (!job) return c.json({ error: "provider-unavailable" }, 503);
    return c.json({ jobId: job.id }, 202);
  });

  r.get("/jobs", (c) => c.json({ active: ctx.runner.active(), recent: ctx.registry.list() }));

  r.get("/jobs/:id", (c) => {
    const job = ctx.registry.get(c.req.param("id"));
    if (!job) return c.json({ error: "not-found" }, 404);
    return c.json({ ...job, log: ctx.registry.getLog(job.id) });
  });

  r.post("/jobs/:id/cancel", (c) => {
    ctx.runner.cancel(c.req.param("id"));
    return c.json({ ok: true });
  });

  r.post("/jobs/:id/retry", (c) => {
    const job = ctx.runner.retry(c.req.param("id"));
    return job ? c.json({ jobId: job.id }, 202) : c.json({ error: "not-found" }, 404);
  });

  r.get("/history", (c) => c.json(ctx.history?.recent() ?? []));

  r.get("/settings", (c) => c.json(ctx.settings));
  r.put("/settings", async (c) => {
    const body = (await c.req.json()) as Partial<typeof ctx.settings>;
    Object.assign(ctx.settings, body);
    return c.json(ctx.settings);
  });

  return r;
}

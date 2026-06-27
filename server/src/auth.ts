import type { MiddlewareHandler } from "hono";

/** Reject /api requests lacking the session token (Bearer header or ?token=). */
export function authMiddleware(token: string): MiddlewareHandler {
  return async (c, next) => {
    const header = c.req.header("Authorization");
    const bearer = header?.startsWith("Bearer ") ? header.slice(7) : null;
    const query = c.req.query("token");
    if (bearer === token || query === token) return next();
    return c.json({ error: "unauthorized" }, 401);
  };
}

export function checkToken(token: string, provided: string | undefined | null): boolean {
  return !!provided && provided === token;
}

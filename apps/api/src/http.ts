// Small pieces every route uses: who is logged in, a rate limit, and reading input with zod.
import { verifyToken } from "@clerk/backend";
import type { Context, MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { z } from "zod";

export type AppEnv = { Variables: { userId: string } };

/** Checks the Clerk token in "Authorization: Bearer ..." and stores the user id. */
export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) {
    throw new HTTPException(401, { message: "Missing token" });
  }
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    throw new HTTPException(503, { message: "Auth is not configured" });
  }
  try {
    const payload = await verifyToken(token, { secretKey });
    c.set("userId", payload.sub);
  } catch {
    throw new HTTPException(401, { message: "Invalid token" });
  }
  await next();
};

/** At most 120 requests per user per minute. Kept in memory, so it resets on restart. */
const requestCounts = new Map<string, { count: number; resetAt: number }>();

export const rateLimit: MiddlewareHandler<AppEnv> = async (c, next) => {
  const key = c.get("userId");
  const now = Date.now();
  const entry = requestCounts.get(key);
  if (!entry || entry.resetAt <= now) {
    requestCounts.set(key, { count: 1, resetAt: now + 60_000 });
  } else if (++entry.count > 120) {
    throw new HTTPException(429, { message: "Too many requests" });
  }
  await next();
};

/** Validates a value with zod. On failure, the API answers 400 with a readable message. */
export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const message = result.error.issues
      .map((issue) => (issue.path.length ? `${issue.path.join(".")}: ` : "") + issue.message)
      .join("; ");
    throw new HTTPException(400, { message });
  }
  return result.data;
}

/** Reads the JSON request body and validates it with zod. */
export async function readJson<S extends z.ZodType>(c: Context, schema: S): Promise<z.output<S>> {
  const body: unknown = await c.req.json().catch(() => {
    throw new HTTPException(400, { message: "Invalid JSON body" });
  });
  return parse(schema, body);
}

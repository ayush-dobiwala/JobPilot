import { app } from "../src/app.js";
import { db } from "../src/db/client.js";
import { users } from "../src/db/schema.js";

export { db };

/** Calls the API as `user` (default "user_test"). Objects in `body` are sent as JSON. */
export function call(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    user?: string | null;
    headers?: Record<string, string>;
  } = {},
) {
  const headers = new Headers(options.headers);
  const user = options.user === undefined ? "user_test" : options.user;
  if (user) headers.set("Authorization", `Bearer ${user}`);

  let body: BodyInit | undefined;
  if (options.body instanceof FormData || typeof options.body === "string") {
    body = options.body;
  } else if (options.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(options.body);
  }

  return app.request(path, {
    method: options.method ?? (body ? "POST" : "GET"),
    headers,
    ...(body !== undefined && { body }),
  });
}

export async function addUser(id = "user_test", plan: "free" | "pro" = "free") {
  await db.insert(users).values({ id, email: `${id}@example.com`, name: "Ada", plan });
}

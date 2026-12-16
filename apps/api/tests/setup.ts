// Runs before every test file.
import { sql } from "drizzle-orm";
import { beforeEach, vi } from "vitest";

// A real Postgres (PGlite, in memory) with the real migrations, instead of DATABASE_URL.
vi.mock("../src/db/client.js", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const schema = await import("../src/db/schema.js");

  const db = drizzle(new PGlite(), { schema });
  await migrate(db, {
    migrationsFolder: new URL("../src/db/migrations", import.meta.url).pathname,
  });
  return { db };
});

// Fake Clerk: in tests, the bearer token is simply the user id.
vi.mock("@clerk/backend", () => ({
  verifyToken: async (token: string) => ({ sub: token }),
  createClerkClient: () => ({
    users: {
      getUser: async (id: string) => ({
        primaryEmailAddressId: "email_1",
        emailAddresses: [{ id: "email_1", emailAddress: `${id}@example.com` }],
        firstName: "Test",
        lastName: "User",
      }),
    },
  }),
}));

process.env.CLERK_SECRET_KEY = "sk_test";
process.env.MOCK_MATCH_SCORER = "true";

// Every test starts with an empty database.
beforeEach(async () => {
  const { db } = await import("../src/db/client.js");
  await db.execute(sql`truncate users, scraped_jobs cascade`);
  vi.restoreAllMocks();
});

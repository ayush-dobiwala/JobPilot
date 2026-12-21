# JobPilot walkthrough

How each feature works, from the button the user clicks to the row saved in the database.
One section per feature.

---

## 1. Sign-in

### What the user does

1. On the landing page they click **Sign in** (or **Create free account**).
2. They type their email and password into the sign-in form.
3. They land on `/dashboard`. The top bar shows their avatar, and the Dashboard shows their
   name and plan.
4. If they open a page like `/applications` while signed out, they are sent to sign-in first.

### Who does what

We don't store passwords. **Clerk** (a hosted login service) owns sign-in: the form, passwords,
sessions and emails. JobPilot only keeps a small `users` row so other tables (applications,
resumes, subscriptions) have something to point to.

### Files that run, in order

**In the browser (`apps/web`)**

1. `src/App.tsx` wraps the whole app in `<ClerkProvider>`, using the public key from
   `src/lib/clerk.ts`. `getClerkAppearance(theme)` gives every Clerk component our colours.
   If the key is missing, it shows a "Add your Clerk keys" message instead of the app.
2. `src/app/auth/SignInPage.tsx` shows Clerk's `<SignIn>` form. It also calls `warmApi()` so a
   sleeping server starts waking up while the user types. After sign-in, Clerk sends the user to
   `/dashboard`. (`SignUpPage.tsx` is the same, with `<SignUp>`.)
3. `src/components/layout/ProtectedRoute.tsx` guards every signed-in page. `<SignedIn>` shows
   the page, and `<SignedOut>` redirects to sign-in.
4. `src/components/layout/AppShell.tsx` (sidebar and top bar) calls `useCurrentUser()`.
5. `src/hooks/useCurrentUser.ts` asks Clerk for a token (`getToken()`), then calls `GET /api/me`.
   The result goes into a small shared store, so Dashboard and Billing reuse it instead of
   asking again.
6. `src/lib/api.ts` → `apiRequest()` adds the header `Authorization: Bearer <token>`, turns an
   error reply into an `ApiError` with the server's message, and gives up after 12 seconds with a
   clear "API timed out" message.

**On the server (`apps/api`)**

7. `src/app.ts` runs `requireAuth` and `rateLimit` on every `/api/*` route.
8. `src/http.ts` → `requireAuth` reads the token, checks it with Clerk's `verifyToken`, and saves
   the user's id (`payload.sub`, for example `user_2abc…`) on the request. No token → `401`.
   Bad token → `401`.
9. `src/routes/me.ts` looks up the `users` row for that id.
   - Found → returns it.
   - Not found → asks Clerk for the user's name and email, inserts the row, and returns it.
     If Clerk can't be reached → `502`.

**At sign-up only**

10. `src/routes/webhooks.ts` → `POST /api/webhooks/clerk`. Clerk calls this when someone signs up.
    It checks Clerk's signature (with `svix`), then inserts the `users` row. It runs before the
    login check because Clerk's servers have no user token.

### What is saved in the database

One row in `users`:

| column       | example                | where it comes from                  |
| ------------ | ---------------------- | ------------------------------------ |
| `id`         | `user_2abc…`           | Clerk's user id (the primary key)    |
| `email`      | `ada@example.com`      | Clerk                                |
| `name`       | `Ada Lovelace` or null | Clerk first name + last name         |
| `plan`       | `free`                 | default; Stripe changes it to `pro`  |
| `created_at` | `2026-12-16 15:20`     | set by the database                  |

Both the webhook and `/api/me` insert with `onConflictDoNothing()`, so if both run, the second
one does nothing and we never get two rows.

### Why it was built this way

- **Clerk instead of our own login.** Passwords, resets and sessions are easy to get wrong.
  A hosted service handles them, and our API only has to check one token.
- **Clerk's id as our primary key.** No mapping table: the id in the token is the id in the
  database.
- **Two ways to create the user row.** The webhook is the normal path. `/api/me` is a backup for
  when the webhook isn't set up (for example locally) or arrives late. Without the backup, a new
  user's first request could find no row.
- **The token goes in every request** and the server checks it every time. The server never
  trusts a user id sent by the browser.
- **One shared `/api/me` request.** The app shell, Dashboard and Billing all need the user. A
  zustand store (the same pattern as `src/stores/theme.ts`) lets them share one request.
- **`warmApi()`** is there because the free hosting plan puts the API to sleep. Waking it during
  sign-in hides most of that delay.


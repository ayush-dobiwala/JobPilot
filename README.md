# JobPilot

A job application tracker. Keep every application on a Kanban board, save a job straight from
its link, and check how well your resume matches a job description.

**Live demo:** [https://jobpilot-a7i.pages.dev](https://jobpilot-a7i.pages.dev)

## What works

- **Sign in and sign up** with Clerk.
- **Applications board:** add, edit, delete and drag cards between Wishlist, Applied,
  Interview, Offer and Rejected. Each card keeps notes and a history of status changes.
- **Add from job link:** paste a job posting URL; the worker reads the page and adds the job to
  Wishlist.
- **Match Scorer:** save resumes (PDF, Word or pasted text), then score one against a job
  description. You get a score, missing keywords and suggested edits. Uses OpenAI or OpenRouter,
  or a simple keyword check when no AI key is set.
- **Analytics:** applications this week, response rate, average days to a response, and a bar
  chart of how many applications are in each column.
- **Settings:** phone, location, LinkedIn, portfolio and work authorization.
- **Billing:** Free (5 match scores a month) or Pro (unlimited) through Stripe Checkout.

Form autofill is not available yet; the Automation page says "coming soon".

## How it fits together

```
apps/web     React + Vite           the website
apps/api     Bun + Hono + Drizzle   the API, talks to Postgres (Supabase), Clerk and Stripe
apps/worker  Python + FastAPI       reads job pages for "Add from job link"
packages/shared-types               TypeScript types shared by web and API
packages/ui                         shared UI helpers
packages/config                     shared TypeScript, ESLint and Prettier settings
```

The web app sends the user's Clerk token with every request. The API checks it and only ever
reads or changes that user's rows. [`docs/WALKTHROUGH.md`](./docs/WALKTHROUGH.md) explains each
feature step by step.

## Run it locally

You need [Bun](https://bun.sh) 1.2+, Python 3.11+, a [Supabase](https://supabase.com) Postgres
database and a [Clerk](https://clerk.com) app. Keys go in `.env` (never commit it); see
[`docs/KEYS_AND_SETUP.md`](./docs/KEYS_AND_SETUP.md).

```bash
bun install
cp .env.example .env          # then fill in the keys
bun run --filter @jobpilot/api db:migrate
bun dev                       # web on :5173, API on :3001
```

Worker, in a second terminal:

```bash
cd apps/worker
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Checks

```bash
bun run test        # API, web and package tests
bun run typecheck
bun run lint
bun run build
cd apps/worker && pytest && ruff check . && mypy app
```

CI (GitHub Actions) runs lint, typecheck, tests and a format check on pull requests and on
pushes to `main`. Deploy steps: [`docs/DEPLOY.md`](./docs/DEPLOY.md).

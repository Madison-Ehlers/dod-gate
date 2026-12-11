# DODGate app

SvelteKit app: the landing page, the definition-of-done editor with versioning, and the JSON API that the MCP
server will call. Architecture: [../docs/architecture](../docs/architecture/README.md).

## Run it

Prerequisites: **Node 22** (`nvm use`; the app refuses Node 23) and a Docker daemon. On macOS without Docker
Desktop: `brew install colima docker-compose && colima start`.

```bash
cp .env.example .env      # add JEV_API_KEY to score items (see "JEV key" below)
npm install
npm run db:start          # Postgres 17 in Docker (compose.yaml), waits on the healthcheck
npm run db:push           # create the tables (prompts to confirm; add -- --force when there is no TTY)
npm run dev               # http://localhost:5173
```

Reset the database with `docker compose down -v && npm run db:start && npm run db:push`.

## JEV key

Scoring calls JEV. Everything else (editing and publishing rubrics) works without a key, and `/api/score`
answers `502 JEV_API_KEY is not set.` until one is configured.

1. Get a key. Either:
   - **TypeSafe direct:** sign in at [console.typesafe.ai](https://console.typesafe.ai), create a key at
     `/keys`. Defaults in `.env.example` already point here. Third-party posts say new signups were paused on
     2026-09-22; if so, use OpenRouter.
   - **OpenRouter:** create a key at [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) and set
     `JEV_BASE_URL=https://openrouter.ai/api/alpha`, `JEV_PATH=/decisions`, `JEV_MODEL=typesafe/jev-1.14`.
2. Put it in `app/.env` as `JEV_API_KEY` (`.env` is gitignored; never commit or paste a key into chat).
3. Run `npm run jev:check`. It makes one tiny live call, prints the last four characters of the key, and says
   whether the key, endpoint and model are accepted. Restart `npm run dev` after changing `.env`.
4. Pinned models: each rubric version stores the `JEV_MODEL` it was created with, so changing `JEV_MODEL`
   only affects new versions.

For deployed environments, set the same variables in the host's secret store, not in the repo.

## Where things are

| Path                                  | What                                                                                      |
| ------------------------------------- | ----------------------------------------------------------------------------------------- |
| `src/routes/+page.svelte`             | Landing page                                                                              |
| `src/routes/rubrics`                  | List and create definitions of done                                                       |
| `src/routes/rubrics/[id]/v/[version]` | Edit a draft, publish it, view published versions                                         |
| `src/routes/api`                      | JSON API (`/api/rubrics`, `/api/rubrics/:id/versions[/:version[/publish]]`, `/api/score`) |
| `src/lib/library.ts`                  | Our library of well-worded "done" questions                                               |
| `src/lib/jev-types.ts`                | Question shapes, validation, and the JEV `questions` payload                              |
| `src/lib/server/rubrics.ts`           | Versioning: drafts, publish, content hash                                                 |
| `src/lib/server/scoring.ts`           | Build the JEV request, interpret answers, store score runs                                |
| `src/lib/server/jev.ts`               | JEV HTTP client with retries                                                              |
| `src/lib/server/db/schema.ts`         | Postgres schema (Drizzle)                                                                 |
| `src/lib/components/ui`               | shadcn-svelte components                                                                  |

## Checks

```bash
npm run check   # types
npm run lint    # prettier + eslint
npm test        # unit tests; set TEST_DATABASE_URL (schema pushed) to also run the Postgres tests
```

## API example

```bash
curl -X POST localhost:5173/api/score -H 'content-type: application/json' -d '{
  "rubricId": "<id>",
  "items": [{
    "source": "github", "externalId": "acme/web#42", "kind": "subtask",
    "title": "Add Export CSV button", "body": "...", "labels": ["feature"],
    "parents": [{ "externalId": "acme/web#40", "kind": "epic", "title": "CSV export for finance", "body": "..." }]
  }]
}'
```

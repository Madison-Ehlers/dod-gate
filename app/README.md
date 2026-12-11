# DODGate app

SvelteKit app: the landing page, the definition-of-done editor with versioning, and the JSON API that the MCP
server will call. Architecture: [../docs/architecture](../docs/architecture/README.md).

## Run it

```bash
cp .env.example .env      # add JEV_API_KEY to score items
npm install
npm run db:start          # Postgres 17 in Docker (compose.yaml)
npm run db:push           # create the tables
npm run dev               # http://localhost:5173
```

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

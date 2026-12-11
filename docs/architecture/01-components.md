# Components

| # | Component | Tech | Status | Owns |
|---|---|---|---|---|
| 1 | Web app | SvelteKit + shadcn-svelte + Tailwind | **v0 now** | Landing page; writing, versioning and publishing definitions of done |
| 2 | API | SvelteKit server routes (`app/src/routes/api`) | **v0 now** (rubrics, versions, score) | The one entry point for the web app and the MCP server |
| 3 | Scoring engine | TypeScript module (`app/src/lib/server/scoring`) | **v0 now** | Builds the JEV request from item + parents + rubric version, normalizes answers, decides pass/fail, stores the run |
| 4 | JEV client | `app/src/lib/server/jev.ts` | **v0 now** | Talks to the JEV decisions API (see [05-jev.md](05-jev.md)) |
| 5 | Database | Postgres 17 in Docker, Drizzle ORM | **v0 now** | Rubrics, versions, questions, items, score runs, answers |
| 6 | Question library | `app/src/lib/library.ts` | **v0 now** | Our curated, well-worded "done" questions customers start from |
| 7 | Tracker connectors | `app/src/lib/server/trackers/*` | later | Fetch an item, its parents and children. GitHub Issues first (sub-issues, milestones); Linear/Jira after |
| 8 | MCP server | MCP TypeScript SDK, thin wrapper over the API | later | Tools the customer's AI client calls (below) |
| 9 | Auth / workspaces | TBD | later | Who the customer is, which rubrics and tracker credentials are theirs |

## Planned MCP tools (component 8)

The MCP server holds no logic; each tool is one API call.

| Tool | Input | Output |
|---|---|---|
| `list_rubrics` | – | Rubrics and their published versions |
| `score_item` | item ref (e.g. `owner/repo#123`), optional rubric | Score, pass/fail, per-question answers with reasons |
| `score_items` | list of refs, or a query (milestone, epic, label) | One result per item, plus a summary |
| `get_score` | item ref | Latest stored result, without re-scoring |
| `explain_failures` | item ref | The failing questions with the language from our library to fix them |

## Boundaries

- **The web app never calls JEV directly.** Everything goes through the API so the web app, the MCP server and
  any future CLI get identical results.
- **Scoring is pure until the last step.** `buildJevRequest()` and `interpret()` are pure functions; only
  `scoreItem()` does I/O (JEV call + DB write). That keeps scoring testable without JEV or Postgres.
- **Trackers are adapters.** They return one shape (`WorkItem` with `parents[]`), so scoring never knows whether
  an item came from GitHub, Linear or Jira.

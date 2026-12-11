# DODGate architecture

DODGate scores work items (tickets, epics, milestones, sub-tasks) against a **definition of done that the
customer writes**. The goal is to have every item well scoped, with a specific and testable "done", before an
AI agent or a person starts on it.

| Doc | What it covers |
|---|---|
| [01-components.md](01-components.md) | The pieces we're building and what each one owns |
| [02-scoring-flow.md](02-scoring-flow.md) | How a "score my items" request goes from the MCP client to JEV and into the database |
| [03-data-model.md](03-data-model.md) | Postgres tables |
| [04-question-versioning.md](04-question-versioning.md) | How definitions of done (question sets) are drafted, published and versioned |
| [05-jev.md](05-jev.md) | How we use JEV, the decision API that does the scoring |
| [06-decisions.md](06-decisions.md) | Decisions made so far, guesses to confirm, and open questions |

## One-minute overview

```mermaid
flowchart LR
  user[Customer's AI client<br/>Claude, Cursor, ...] -- MCP --> mcp[DODGate MCP server<br/>later]
  mcp -- HTTPS --> api[DODGate API<br/>SvelteKit server routes]
  web[DODGate web app<br/>SvelteKit + shadcn-svelte] --> api
  api -- fetch item + parents --> tracker[(Tracker<br/>GitHub Issues first)]
  api -- state + questions --> jev[JEV decisions API]
  api --> db[(Postgres)]
```

1. The customer defines **done** in the web app as a set of questions (a *rubric*), starting from our library
   of well-worded questions. Each publish creates a new immutable **version**.
2. The customer connects DODGate to their AI client over **MCP** and asks it to score their items.
3. The **API** fetches each item with its **parent chain** (epic, milestone, parent issue) so the scorer can
   judge an item in context, sends it to **JEV** with the questions of the pinned rubric version, and stores
   every answer linked to the question that produced it.
4. The result says which criteria passed, which failed, and why, per item.

## Repo layout

```
docs/architecture/   these docs
app/                 SvelteKit app: web UI + API + DB schema (Drizzle) + JEV client
app/compose.yaml     Postgres for local development (docker compose)
```

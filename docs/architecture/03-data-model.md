# Data model (Postgres)

Source of truth: `app/src/lib/server/db/schema.ts` (Drizzle). Apply it with `npm run db:push` during
development; switch to generated migrations (`db:generate` / `db:migrate`) before the first real deployment.

```mermaid
erDiagram
  workspace ||--o{ rubric : owns
  rubric ||--o{ rubric_version : has
  rubric_version ||--o{ question : contains
  workspace ||--o{ work_item : tracks
  work_item ||--o{ work_item : "parent of"
  work_item ||--o{ score_run : scored_by
  rubric_version ||--o{ score_run : "scored with"
  score_run ||--o{ score_answer : has
  question ||--o{ score_answer : answers
```

| Table | Key columns | Notes |
|---|---|---|
| `workspace` | id, name, slug | One per customer. v0 uses a single default workspace (no auth yet). |
| `rubric` | id, workspace_id, name, description | A definition of done, e.g. "Agent-ready feature". |
| `rubric_version` | id, rubric_id, version (int), status (`draft`/`published`/`archived`), jev_model, pass_score, changelog, content_hash, published_at | At most one draft per rubric. Published rows are never updated. |
| `question` | id, rubric_version_id, key, position, type (`noul`/`score`/`choice`), instructions, criteria (jsonb), weight, threshold, required, library_id | `key` is the JEV question key; unique per version. `library_id` records which library question it came from, if any. |
| `work_item` | id, workspace_id, source, external_id, url, kind, title, body, labels, parent_id, fetched_at | A snapshot of the tracker item at scoring time. Unique on (workspace, source, external_id). |
| `score_run` | id, work_item_id, rubric_version_id, jev_model (as resolved by JEV), state (jsonb), score, passed, duration_ms, error, created_at | One row per item per scoring. `state` is exactly what JEV saw. |
| `score_answer` | id, score_run_id, question_id, raw (jsonb), value (0..1), confidence, passed | One row per question in the run. |

Why snapshots: an item's title and body change after it's scored. Keeping the `state` sent to JEV on the run
makes every score reproducible and explainable later.

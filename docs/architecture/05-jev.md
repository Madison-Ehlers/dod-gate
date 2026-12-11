# JEV

> **To confirm with Madison:** we're assuming "JEV" is **Jev, TypeSafe AI's decision model**. It's a "System One"
> model that answers typed questions about a `state` with calibrated probabilities instead of generating text.
> The request shape below comes from public docs listed at the end, not from a live call.

## Why JEV fits

DODGate asks the same kind of question over and over: *does this item meet this criterion?* JEV is built for
exactly that. It returns a probability or a level for each question, typically in under a second, and costs
little per call. Calibrated probabilities give us thresholds we can tune per question instead of a binary
LLM opinion.

## Request

`POST {JEV_BASE_URL}{JEV_PATH}` with `Authorization: Bearer $JEV_API_KEY`

Direct TypeSafe is `https://api.typesafe.ai/v1/systemone` (probed 2026-12-11: `/v1/decisions` is a 404, `/v1/systemone`
asks for a key). OpenRouter's is `https://openrouter.ai/api/alpha/decisions` with model `typesafe/jev-1.14`. The
body shape below is from public docs and is confirmed only once `npm run jev:check` passes with a real key.

```json
{
  "model": "jev-1.14.0",
  "state": { "item": { "...": "..." }, "parents": [] },
  "questions": {
    "has_testable_criteria": {
      "type": "noul",
      "instructions": "Is every acceptance criterion specific and objectively testable...?",
      "criteria": { "true": "Each criterion names a number, exact behavior or example", "false": "..." }
    },
    "scope_size": {
      "type": "score",
      "instructions": "How well bounded is the work?",
      "criteria": ["Unbounded or an epic", "Several loosely related changes", "One change, edges unclear", "One reviewable change with explicit boundaries"]
    },
    "work_type": {
      "type": "choice",
      "instructions": "What kind of work is this?",
      "criteria": { "feature": null, "bug": null, "chore": null, "unclear": "Can't tell what kind of work this is" }
    }
  }
}
```

| Type | `criteria` | Answer fields |
|---|---|---|
| `noul` | optional `{true, false}` descriptions | `noul` (probability of yes) |
| `score` | array of 2–10 levels, lowest first | `score` (fractional level), `confidence`, `probabilities` |
| `choice` | map of 1–255 options to description or null | `choice`, `confidence`, `probabilities` |

Response: `{ "model": "jev-1.14.0", "answers": { "<key>": { ... } }, "usage": { ... } }`.

## Configuration

| Env var | Default | |
|---|---|---|
| `JEV_API_KEY` | – | Required to score |
| `JEV_BASE_URL` | `https://api.typesafe.ai/v1` | Point at a gateway (OpenRouter, Vercel AI Gateway) if we go through one |
| `JEV_PATH` | `/systemone` | `/decisions` for OpenRouter |
| `JEV_MODEL` | `jev-1.14.0` | Default for new rubric versions; each version pins its own |

## Handling

- One call per item answers all its questions.
- Retry `429` and `529` with `Retry-After`; give up after 3 tries and store the run with `error` set.
- A question key missing from the answers is stored as an error answer and fails the question.

## Sources

- [AIML API: typesafe/jev reference](https://docs.aimlapi.com/api-references/decision-models/typesafe/jev)
- [AI SDK: TypeSafe AI provider](https://ai-sdk.dev/providers/ai-sdk-providers/typesafe-ai)
- [Vercel: TypeSafe Jev and the AI SDK](https://vercel.com/kb/guide/typesafe-jev-and-ai-sdk)
- [promptfoo: TypeSafe provider](https://www.promptfoo.dev/docs/providers/typesafe/)

# Scoring flow

```mermaid
sequenceDiagram
  participant C as Customer AI client
  participant M as MCP server (later)
  participant A as DODGate API
  participant T as Customer's tracker
  participant J as JEV
  participant D as Postgres

  C->>M: "score every item in milestone Q1"
  M->>A: POST /api/score {items | query, rubricId}
  A->>D: load published rubric version (questions)
  loop each item
    A->>T: fetch item + parent chain (epic / milestone / parent issue)
    A->>A: buildJevRequest(item, parents, version)
    A->>J: POST decisions {model, state, questions}
    J-->>A: answers per question key
    A->>A: interpret(): normalize 0..1, pass/fail per question, weighted total
    A->>D: insert score_run + score_answers (linked to question ids)
  end
  A-->>M: results
  M-->>C: table of scores + what to fix
```

## The item and its parents

An item is never scored alone. A sub-task like "add the export button" is only well scoped relative to its epic
("CSV export for finance"). The tracker adapter returns:

```ts
type WorkItem = {
  source: 'github' | 'linear' | 'jira' | 'manual';
  externalId: string;           // e.g. "acme/web#123"
  url?: string;
  kind: 'epic' | 'milestone' | 'issue' | 'subtask';
  title: string;
  body: string;
  labels: string[];
  parents: WorkItem[];          // nearest first: parent issue, then epic, then milestone
};
```

For GitHub Issues: parent issue via the sub-issues API, milestone via `issue.milestone`. Parents are trimmed
(title + first ~1,500 characters of body) to keep the JEV state small.

## What JEV receives

`state` is JSON (JEV accepts strings, objects or arrays):

```json
{
  "item": { "kind": "issue", "title": "...", "body": "...", "labels": ["feature"] },
  "parents": [ { "kind": "epic", "title": "...", "body": "..." } ]
}
```

`questions` is the rubric version's questions, keyed by question key, in JEV's format (see [05-jev.md](05-jev.md)).
One JEV call per item answers every question.

## Turning answers into a score

Each question has a `type`, a `weight`, a `threshold` and `required`:

| JEV type | Raw answer | Normalized value (0..1) |
|---|---|---|
| `noul` (yes/no) | probability of yes | the probability |
| `score` (ordered levels) | fractional level index | `score / (levels - 1)` |
| `choice` | probability per option | sum of probabilities of the options marked `passing` |

- A question **passes** when its normalized value is at least its `threshold` (default 0.7).
- The **item score** is the weighted mean of normalized values, 0 to 100.
- The item **passes** when every `required` question passes and the score is at least the rubric's
  `passScore`.

Every stored answer keeps the raw JEV answer, the normalized value, the confidence, and the id of the question
row it answers, so a score can always be traced back to the exact wording that produced it.

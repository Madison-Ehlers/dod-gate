# Versioning definitions of done

A **rubric** is a customer's definition of done. Its content (the questions sent to JEV, their wording, weights,
thresholds, and the JEV model) lives in **versions**.

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> draft: create rubric / "new version"
  draft --> draft: edit questions
  draft --> published: publish
  published --> archived: a newer version is published
```

- **Draft**: editable. A rubric has at most one draft. "New version" copies the latest published version into a
  new draft, so edits never touch what's live.
- **Published**: immutable. Publishing stamps `published_at`, computes a `content_hash` of the JEV payload, and
  archives the previous published version. Scoring always uses the latest published version unless a caller pins
  a version number.
- **Archived**: kept forever, because old score runs reference it.

Publishing is refused when the draft is empty, a question key is duplicated, a `choice` question has no passing
option, or a `score` question has fewer than 2 or more than 10 levels (JEV's limits).

## What counts as a change

Anything that changes what JEV receives or how we read its answer gets a new version: wording, criteria,
question added/removed, weight, threshold, required, pass score, or JEV model. The `content_hash` lets us skip
publishing a version identical to the current one.

## Pinning the JEV model

Each version stores the JEV model it was written for (default `jev-1.14.0`, a pinned release, not the floating
`jev-latest`), so a JEV release can't silently change scores. Moving to a new JEV release is itself a new
version, and the customer can compare the two on the same items before switching.

## Question library

Customers start from our library (`app/src/lib/library.ts`) of carefully worded questions grouped by theme:
scope, acceptance criteria, testability, verification, context and dependencies, and bugs. Adding a library
question copies its wording into the draft, so the customer can edit it freely; `library_id` remembers where it
came from so we can suggest improved wording later.

## API

| Method | Path | Does |
|---|---|---|
| GET | `/api/rubrics` | List rubrics with their latest published version |
| POST | `/api/rubrics` | Create a rubric with an empty draft |
| GET | `/api/rubrics/:id/versions` | List versions |
| POST | `/api/rubrics/:id/versions` | Start a new draft from the latest published version |
| GET | `/api/rubrics/:id/versions/:version` | One version with its questions, plus the exact JEV `questions` payload |
| POST | `/api/rubrics/:id/versions/:version/publish` | Publish the draft |
| POST | `/api/score` | Score items with a rubric's published version |

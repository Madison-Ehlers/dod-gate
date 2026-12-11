# dod-gate

A **definition of done gate** for GitHub Issues. Before an AI agent (or a person) starts on an issue,
dod-gate checks that the work is well scoped and that "done" is specific and testable, then tells the
author exactly what's missing and how to fix it.

Each team writes its own checks in `.dodgate.yml`, so "done" means what it means in your context.

```
$ dodgate check --file examples/issues/vague.md      # output shortened; llm lines illustrative
FAIL  score 27/100
  [FAIL] Problem statement (required)
         missing: No section headed 'Problem' / 'Context' / 'Background' / 'Why' / 'Summary' / 'Goal'.
         fix: Add a `## Problem` section: who is affected, what happens today, and why it matters now.
  [FAIL] Criteria are specific and testable (required)
         missing: "Dashboard is faster" has no measurable target.
         fix: - [ ] Dashboard first load (p95) is under <target ms> on the staging dataset
  ...
```

## How it works

1. Load the team's checks from `.dodgate.yml`.
2. Read the issue (GitHub API, an Actions event, or a local markdown file).
3. Run **rule checks** (instant, free): required sections, acceptance-criteria lists, banned vague words,
   placeholders like TBD, labels.
4. Run **judgment checks** with Claude in one request: "is every criterion testable?", "is this one
   reviewable unit of work?". Each failure comes back with the exact gap and a suggested rewrite.
5. Score the issue. It passes when every `required` check passes and the score is at least `pass_score`.
6. In GitHub Actions: post one report comment (updated on every edit) and set `dod:ready` or `dod:needs-work`.

Exit codes: `0` ready, `1` needs work, `2` usage/config error, so an agent orchestrator can call
`dodgate check --issue owner/repo#123` and refuse to start on a non-zero exit.

## Configure your definition of done

`dodgate init` writes a starter `.dodgate.yml`. A check looks like this:

```yaml
checks:
  - id: acceptance-criteria
    title: Acceptance criteria list
    type: checklist                 # section | checklist | pattern | label | llm
    headings: ["Acceptance criteria", "Definition of done", "Done when"]
    min_items: 2
    severity: required              # required blocks the gate; recommended only lowers the score
    fix: Add a `## Acceptance criteria` checklist with one observable outcome per line.

  - id: testable-criteria
    type: llm
    severity: required
    question: >-
      Is every acceptance criterion specific and objectively testable, so an agent could
      write a pass/fail check for it without asking a follow-up question?
    guidance: Fail on unmeasurable words (fast, intuitive, robust) with no number or exact behavior.

  - id: repro-steps                 # only runs on issues labeled bug
    type: checklist
    headings: ["Steps to reproduce"]
    applies_to: {labels: ["bug"]}
```

| Type | Passes when | Options |
|---|---|---|
| `section` | a heading matching any alias has enough content | `headings`, `min_words` |
| `checklist` | a heading has enough list items | `headings`, `min_items`, `item_style: any \| checkbox` |
| `pattern` | regex rules hold | `must_match`, `must_not_match`, `in_headings` |
| `label` | the issue has one of the labels | `any_of` |
| `llm` | Claude answers the question "yes" | `question`, `guidance` |

Every check also takes `title`, `severity`, `weight`, `fix` and `applies_to: {labels, not_labels}`.
Top-level options: `model`, `effort`, `pass_score`, `labels.ready`, `labels.needs_work`, `skip_labels`.
See [`dodgate/default_config.yml`](dodgate/default_config.yml) for a full, commented example.

## Use it

### Locally

```bash
pip install -e .
export ANTHROPIC_API_KEY=...        # only needed for llm checks; or use --no-llm
dodgate check --file examples/issues/good.md
dodgate check --issue owner/repo#123 --format markdown   # GITHUB_TOKEN for private repos
```

### In GitHub Actions

Add `ANTHROPIC_API_KEY` as a repository secret, then:

```yaml
on:
  issues:
    types: [opened, edited, reopened, labeled, unlabeled]
permissions:
  issues: write
jobs:
  gate:
    if: github.event.action != 'labeled' && github.event.action != 'unlabeled' || !startsWith(github.event.label.name, 'dod:')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4          # so the action can read your .dodgate.yml
      - uses: Madison-Ehlers/dod-gate@main
        with:
          anthropic-api-key: ${{ secrets.ANTHROPIC_API_KEY }}
```

Inputs: `config`, `comment`, `label`, `fail-on-needs-work`. Output: `passed`.
Without an API key the action runs only the rule checks.

[`.github/ISSUE_TEMPLATE/agent-ready.md`](.github/ISSUE_TEMPLATE/agent-ready.md) is an issue template whose
headings match the default checks.

## Development

```bash
pip install -e '.[dev]'
pytest
```

Design notes and open questions: [`docs/DESIGN.md`](docs/DESIGN.md).

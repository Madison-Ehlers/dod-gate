# dod-gate design (v0.1)

## Goal
Stop poorly defined GitHub issues from reaching AI agents. An issue is "ready" when the work is well
scoped and the definition of done is specific and easily testable. Teams decide what that means for them.

## Shape
- **Python CLI** (`dodgate check`) that grades one issue and exits 0/1. Usable by a person, a CI job,
  or an agent orchestrator as a pre-flight check.
- **GitHub Action** (`action.yml`) that runs the CLI on `issues` events, keeps one report comment up to
  date, and sets `dod:ready` / `dod:needs-work`.
- **Config** (`.dodgate.yml`) is a list of checks. Two families:
  - *Rule checks* (`section`, `checklist`, `pattern`, `label`): deterministic, free, explainable.
    They catch structure: is there a scope, are there criteria, are there placeholders.
  - *Judgment checks* (`llm`): a plain-language question per check, answered by Claude. They catch
    quality: is each criterion actually testable, is this one unit of work. All llm checks go in one
    request with a JSON schema, so cost is one call per issue run.
- `applies_to` lets one config hold different rules per issue type (bugs need repro steps, features don't).
- `severity: required` blocks; `recommended` only lowers the score. `pass_score` is an extra floor.

## Decisions made without asking (please confirm or change)
1. **Python** for the CLI, packaged so the Action installs it from this repo.
2. **Markdown headings** are how structure is found (works with templates and issue forms). Bold-line
   headings like `**Scope**` also count.
3. **Default checks** in `default_config.yml` reflect "well scoped + specific, testable done":
   problem, scope, out of scope, single unit of work (llm), acceptance criteria list, testable criteria
   (llm), no vague words, how to verify (llm), no TBD/TODO, type label, plus bug-only repro steps.
4. **Claude Opus 5.5 at medium effort** for llm checks, with server-side fallback on a safety decline.
   Model and effort are config options.
5. **Without an API key**, llm checks are skipped and the gate decides on rule checks only. That means
   an issue can get `dod:ready` without the testability check having run. A stricter option would be
   to treat skipped required checks as not passed.
6. **Non-blocking by default** in Actions: the job reports and labels but doesn't fail
   (`fail-on-needs-work: true` to change). Agents should key off the `dod:ready` label or the CLI exit code.

## Open questions
- Where should the gate sit relative to the agent: label-based (agent only picks up `dod:ready`), or a
  direct CLI call inside the agent's start-up?
- Should the bot offer a rewritten issue body (a suggested edit), or only comment?
- Is one config per repo enough, or do you need an org-wide default that repos extend?
- Issue forms (YAML templates) vs markdown templates: which do teams use today?

## Not built yet
- Real-world tuning of the llm prompt against your past issues (the prompt is untested against the live API
  in this environment because no API key was available; it is unit-tested with a stub client).
- Org-level config inheritance, caching results by issue body hash, GitHub Projects field checks.

# Decisions

## Made by Madison
- Work items live in **GitHub Issues** first. Scoring must account for parent structure: epics, milestones,
  sub-tickets.
- **JEV** is the decision API that scores items.
- The **customer defines done**; DODGate offers well-worded language to help them.
- Customers connect over **MCP** and ask it to score their items. The MCP server comes later.
- **Postgres in Docker** for now. **SvelteKit** for the web app and the backend. **shadcn-svelte** for UI.
- The UI stays very simple: a landing page with minimal text.
- Versioning of the questions/prompts sent to JEV is needed now.

## Guesses to confirm
1. JEV is TypeSafe AI's Jev decision model ([05-jev.md](05-jev.md)).
2. Versions are immutable once published, and scoring uses the latest published version
   ([04-question-versioning.md](04-question-versioning.md)).
3. Each version pins a JEV release (`jev-1.14.0`) rather than `jev-latest`.
4. Pass/fail comes from per-question thresholds plus a weighted score.
5. Drizzle ORM for the schema and queries (comes with the SvelteKit `sv` scaffolding).
6. No auth in v0: a single default workspace.
7. The shadcn-svelte components in `app/src/lib/components/ui` were written by hand in shadcn-svelte's style,
   because the shadcn-svelte registry host was blocked in the build environment. Re-running
   `npx shadcn-svelte add button card input textarea label badge` replaces them with the official versions.
8. Imports use `$lib`, through SvelteKit's `alias` option (deprecated in SvelteKit 3, which prefers `#lib`
   subpath imports). shadcn-svelte's docs and generated code still use `$lib`.

## Open questions
- Which trackers after GitHub: Linear, Jira?
- Does a customer have one definition of done, or one per item kind (epic vs issue vs bug)?
- Should DODGate write results back to the tracker (a label or comment), or only answer over MCP?
- How do customers sign in, and where do we keep their tracker tokens?
- Hosting for the app and Postgres once it leaves local Docker.

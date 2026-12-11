"""dodgate: check that a GitHub issue has a real definition of done before work starts.

  dodgate check --issue owner/repo#123          # fetch from GitHub
  dodgate check --file ticket.md                # local markdown
  dodgate check --event $GITHUB_EVENT_PATH --comment --label   # inside GitHub Actions
  dodgate init                                  # write a starter .dodgate.yml

Exit codes: 0 ready, 1 needs work, 2 usage or config error.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from importlib import resources
from pathlib import Path

from .checks import evaluate
from .config import ConfigError, load_config
from .issue import fetch_issue, issue_from_event, issue_from_file
from .report import to_markdown, to_text


def cmd_init(args) -> int:
    dest = Path(args.path)
    if dest.exists() and not args.force:
        print(f"{dest} already exists (use --force to overwrite).", file=sys.stderr)
        return 2
    dest.write_text(resources.files("dodgate").joinpath("default_config.yml").read_text(encoding="utf-8"))
    print(f"Wrote {dest}. Edit the checks to match your team's definition of done.")
    return 0


def cmd_check(args) -> int:
    try:
        config = load_config(args.config)
    except (ConfigError, OSError) as e:
        print(f"Config error: {e}", file=sys.stderr)
        return 2

    if args.issue:
        issue = fetch_issue(args.issue)
    elif args.event:
        issue = issue_from_event(args.event)
    elif args.file:
        issue = issue_from_file(args.file, labels=args.labels.split(",") if args.labels else None)
    else:
        print("Give --issue, --event or --file.", file=sys.stderr)
        return 2

    judge = None
    if not args.no_llm and any(c.type == "llm" for c in config.checks):
        from .llm import ClaudeJudge

        try:
            judge = ClaudeJudge(config)
        except Exception as e:
            print(f"Can't start the LLM judge ({e}); running rule-based checks only.", file=sys.stderr)

    gate = evaluate(config, issue, judge=judge)

    if args.format == "json":
        print(json.dumps(gate.to_dict(), indent=2))
    elif args.format == "markdown":
        print(to_markdown(gate, issue.title))
    else:
        print(to_text(gate))

    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(to_markdown(gate, issue.title) + "\n")

    if (args.comment or args.label) and not gate.skipped_reason:
        if not (issue.repo and issue.number):
            print("Can't post: the issue has no repo/number (use --issue or --event).", file=sys.stderr)
            return 2
        from .github import GitHub

        gh = GitHub()
        if args.comment:
            url = gh.upsert_comment(issue.repo, issue.number, to_markdown(gate, issue.title))
            print(f"Report posted: {url}", file=sys.stderr)
        if args.label:
            add, remove = ((config.ready_label, config.needs_work_label) if gate.passed
                           else (config.needs_work_label, config.ready_label))
            gh.set_labels(issue.repo, issue.number, add=add, remove=remove)

    return 0 if gate.passed else 1


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="dodgate", description=__doc__.split("\n")[0])
    sub = p.add_subparsers(dest="cmd", required=True)

    c = sub.add_parser("check", help="Grade an issue against .dodgate.yml")
    src = c.add_mutually_exclusive_group()
    src.add_argument("--issue", help="owner/repo#123 or an issue URL")
    src.add_argument("--event", help="Path to a GitHub `issues` event payload")
    src.add_argument("--file", help="Local markdown file (first line `# Title`)")
    c.add_argument("--labels", help="Comma-separated labels for --file")
    c.add_argument("--config", help="Path to config (default: .dodgate.yml)")
    c.add_argument("--no-llm", action="store_true", help="Skip LLM checks (offline, free)")
    c.add_argument("--format", choices=["text", "markdown", "json"], default="text")
    c.add_argument("--comment", action="store_true", help="Post/update the report as an issue comment")
    c.add_argument("--label", action="store_true", help="Set the ready / needs-work label")
    c.set_defaults(fn=cmd_check)

    i = sub.add_parser("init", help="Write a starter .dodgate.yml")
    i.add_argument("path", nargs="?", default=".dodgate.yml")
    i.add_argument("--force", action="store_true")
    i.set_defaults(fn=cmd_init)

    args = p.parse_args(argv)
    return args.fn(args)


if __name__ == "__main__":
    sys.exit(main())

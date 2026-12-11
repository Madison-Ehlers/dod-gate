"""Load and validate a team's .dodgate.yml.

A config is a list of checks. Each check says what "done" needs to contain for
this team, how much it matters, and how to fix the issue when it is missing.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

CHECK_TYPES = {"section", "checklist", "pattern", "label", "llm"}
SEVERITIES = {"required", "recommended"}
DEFAULT_WEIGHTS = {"required": 3, "recommended": 1}

DEFAULT_CONFIG_NAMES = (".dodgate.yml", ".dodgate.yaml", ".github/dodgate.yml")


class ConfigError(ValueError):
    pass


@dataclass
class Check:
    id: str
    type: str
    title: str
    severity: str = "required"
    weight: int = 3
    fix: str = ""
    # section / checklist
    headings: list[str] = field(default_factory=list)
    min_words: int = 0
    min_items: int = 1
    item_style: str = "any"  # any (bullets, numbers, checkboxes) | checkbox
    # pattern
    must_match: str | None = None
    must_not_match: str | None = None
    in_headings: list[str] = field(default_factory=list)
    # label
    any_of: list[str] = field(default_factory=list)
    # llm
    question: str = ""
    guidance: str = ""
    # scoping: only run on issues carrying one of these labels / none of these
    applies_to_labels: list[str] = field(default_factory=list)
    skip_for_labels: list[str] = field(default_factory=list)

    def applies(self, labels: list[str]) -> bool:
        lower = {l.lower() for l in labels}
        if self.applies_to_labels and not lower & {l.lower() for l in self.applies_to_labels}:
            return False
        if lower & {l.lower() for l in self.skip_for_labels}:
            return False
        return True


@dataclass
class Config:
    checks: list[Check]
    model: str = "claude-opus-5-5"
    effort: str = "medium"
    pass_score: int = 0
    ready_label: str = "dod:ready"
    needs_work_label: str = "dod:needs-work"
    skip_labels: list[str] = field(default_factory=lambda: ["dod:skip"])


def _as_list(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        return [value]
    return [str(v) for v in value]


def parse_config(data: dict[str, Any]) -> Config:
    if not isinstance(data, dict):
        raise ConfigError("Config must be a YAML mapping.")
    raw_checks = data.get("checks")
    if not raw_checks:
        raise ConfigError("Config needs a non-empty `checks:` list.")

    checks: list[Check] = []
    seen: set[str] = set()
    for i, raw in enumerate(raw_checks):
        where = f"checks[{i}]"
        if not isinstance(raw, dict):
            raise ConfigError(f"{where} must be a mapping.")
        cid = raw.get("id")
        if not cid:
            raise ConfigError(f"{where} needs an `id`.")
        if cid in seen:
            raise ConfigError(f"Duplicate check id `{cid}`.")
        seen.add(cid)
        ctype = raw.get("type")
        if ctype not in CHECK_TYPES:
            raise ConfigError(f"Check `{cid}`: type must be one of {sorted(CHECK_TYPES)}.")
        severity = raw.get("severity", "required")
        if severity not in SEVERITIES:
            raise ConfigError(f"Check `{cid}`: severity must be `required` or `recommended`.")
        applies = raw.get("applies_to") or {}

        check = Check(
            id=cid,
            type=ctype,
            title=raw.get("title", cid.replace("-", " ").capitalize()),
            severity=severity,
            weight=int(raw.get("weight", DEFAULT_WEIGHTS[severity])),
            fix=str(raw.get("fix", "")).strip(),
            headings=_as_list(raw.get("headings")),
            min_words=int(raw.get("min_words", 0)),
            min_items=int(raw.get("min_items", 1)),
            item_style=raw.get("item_style", "any"),
            must_match=raw.get("must_match"),
            must_not_match=raw.get("must_not_match"),
            in_headings=_as_list(raw.get("in_headings")),
            any_of=_as_list(raw.get("any_of")),
            question=str(raw.get("question", "")).strip(),
            guidance=str(raw.get("guidance", "")).strip(),
            applies_to_labels=_as_list(applies.get("labels")),
            skip_for_labels=_as_list(applies.get("not_labels")),
        )
        if ctype in {"section", "checklist"} and not check.headings:
            raise ConfigError(f"Check `{cid}`: `{ctype}` checks need `headings`.")
        if ctype == "checklist" and check.item_style not in {"any", "checkbox"}:
            raise ConfigError(f"Check `{cid}`: item_style must be `any` or `checkbox`.")
        if ctype == "pattern":
            if not (check.must_match or check.must_not_match):
                raise ConfigError(f"Check `{cid}`: pattern checks need `must_match` or `must_not_match`.")
            for rx in (check.must_match, check.must_not_match):
                if rx:
                    try:
                        re.compile(rx)
                    except re.error as e:
                        raise ConfigError(f"Check `{cid}`: bad regex {rx!r}: {e}") from e
        if ctype == "label" and not check.any_of:
            raise ConfigError(f"Check `{cid}`: label checks need `any_of`.")
        if ctype == "llm" and not check.question:
            raise ConfigError(f"Check `{cid}`: llm checks need a `question`.")
        checks.append(check)

    labels = data.get("labels") or {}
    return Config(
        checks=checks,
        model=data.get("model", "claude-opus-5-5"),
        effort=data.get("effort", "medium"),
        pass_score=int(data.get("pass_score", 0)),
        ready_label=labels.get("ready", "dod:ready"),
        needs_work_label=labels.get("needs_work", "dod:needs-work"),
        skip_labels=_as_list(data.get("skip_labels", ["dod:skip"])),
    )


def load_config(path: str | Path | None = None) -> Config:
    if path is None:
        for name in DEFAULT_CONFIG_NAMES:
            if Path(name).exists():
                path = name
                break
        else:
            raise ConfigError(
                "No config found. Create .dodgate.yml (run `dodgate init`) or pass --config."
            )
    with open(path, encoding="utf-8") as f:
        return parse_config(yaml.safe_load(f))

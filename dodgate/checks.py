"""Run a config's checks against an issue and decide whether it passes the gate."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field

from .config import Check, Config
from .issue import Issue

PASS, FAIL, SKIP, ERROR = "pass", "fail", "skip", "error"

LIST_ITEM_RE = re.compile(r"^\s*(?:[-*+]|\d+[.)])\s+(.*\S)")
CHECKBOX_RE = re.compile(r"^\s*[-*+]\s+\[[ xX]\]\s+(.*\S)")


@dataclass
class Result:
    id: str
    title: str
    type: str
    severity: str
    weight: int
    status: str
    gap: str = ""  # what is missing, specifically
    evidence: str = ""  # what we found in the issue
    suggestion: str = ""  # how to fix it

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class GateResult:
    passed: bool
    score: int
    results: list[Result]
    skipped_reason: str = ""
    notes: list[str] = field(default_factory=list)

    @property
    def failures(self) -> list[Result]:
        return [r for r in self.results if r.status in (FAIL, ERROR)]

    def to_dict(self) -> dict:
        return {
            "passed": self.passed,
            "score": self.score,
            "skipped_reason": self.skipped_reason,
            "notes": self.notes,
            "results": [r.to_dict() for r in self.results],
        }


def _result(check: Check, status: str, **kw) -> Result:
    kw.setdefault("suggestion", check.fix if status == FAIL else "")
    return Result(id=check.id, title=check.title, type=check.type, severity=check.severity,
                  weight=check.weight, status=status, **kw)


def _words(text: str) -> int:
    return len(re.findall(r"\w+", text))


def _snippet(text: str, n: int = 160) -> str:
    text = " ".join(text.split())
    return text if len(text) <= n else text[: n - 1] + "…"


def run_section(check: Check, issue: Issue) -> Result:
    sec = issue.find_section(check.headings)
    names = " / ".join(f"'{h}'" for h in check.headings)
    if not sec:
        return _result(check, FAIL, gap=f"No section headed {names}.")
    words = _words(sec.body)
    if words < check.min_words:
        return _result(check, FAIL, evidence=_snippet(sec.body) or "(empty)",
                       gap=f"'{sec.heading}' has {words} words; needs at least {check.min_words}.")
    return _result(check, PASS, evidence=_snippet(sec.body))


def run_checklist(check: Check, issue: Issue) -> Result:
    sec = issue.find_section(check.headings)
    names = " / ".join(f"'{h}'" for h in check.headings)
    if not sec:
        return _result(check, FAIL, gap=f"No section headed {names}.")
    items: list[str] = []
    for line in sec.body.splitlines():
        if check.item_style == "checkbox":
            m = CHECKBOX_RE.match(line)
        else:
            m = LIST_ITEM_RE.match(line)
        if m:
            items.append(re.sub(r"^\[[ xX]\]\s*", "", m.group(1)))
    if len(items) < check.min_items:
        kind = "checkbox items (`- [ ] ...`)" if check.item_style == "checkbox" else "list items"
        return _result(check, FAIL, evidence=_snippet(sec.body) or "(empty)",
                       gap=f"'{sec.heading}' has {len(items)} {kind}; needs at least {check.min_items}.")
    return _result(check, PASS, evidence=f"{len(items)} items, e.g. \"{_snippet(items[0], 100)}\"")


def run_pattern(check: Check, issue: Issue) -> Result:
    if check.in_headings:
        sec = issue.find_section(check.in_headings)
        if not sec:
            # Nothing to scan; a separate section/checklist check reports the missing section.
            return _result(check, SKIP, gap="section to scan is missing")
        text, where = sec.body, f"'{sec.heading}'"
    else:
        text, where = issue.text, "The issue"
    if check.must_match and not re.search(check.must_match, text, re.MULTILINE):
        return _result(check, FAIL, gap=f"{where} doesn't contain the expected pattern.")
    if check.must_not_match:
        hits = []
        for m in re.finditer(check.must_not_match, text, re.MULTILINE):
            if m.group(0) not in hits:
                hits.append(m.group(0))
        if hits:
            shown = ", ".join(f"\"{h}\"" for h in hits[:6])
            return _result(check, FAIL, evidence=shown, gap=f"{where} uses {shown}.")
    return _result(check, PASS)


def run_label(check: Check, issue: Issue) -> Result:
    have = {l.lower() for l in issue.labels}
    if have & {l.lower() for l in check.any_of}:
        return _result(check, PASS, evidence=", ".join(issue.labels))
    return _result(check, FAIL, gap=f"Needs one of these labels: {', '.join(check.any_of)}.")


RUNNERS = {"section": run_section, "checklist": run_checklist, "pattern": run_pattern, "label": run_label}


def score(results: list[Result]) -> int:
    counted = [r for r in results if r.status != SKIP]
    total = sum(r.weight for r in counted)
    if not total:
        return 100
    return round(100 * sum(r.weight for r in counted if r.status == PASS) / total)


def evaluate(config: Config, issue: Issue, judge=None) -> GateResult:
    """Run every applicable check. `judge` grades llm checks; None skips them."""
    skip = {l.lower() for l in config.skip_labels} & {l.lower() for l in issue.labels}
    if skip:
        return GateResult(passed=True, score=100, results=[],
                          skipped_reason=f"Issue has skip label {sorted(skip)[0]}.")

    applicable = [c for c in config.checks if c.applies(issue.labels)]
    by_id: dict[str, Result] = {}
    notes: list[str] = []

    for c in applicable:
        if c.type in RUNNERS:
            by_id[c.id] = RUNNERS[c.type](c, issue)

    llm_checks = [c for c in applicable if c.type == "llm"]
    if llm_checks:
        if judge is None:
            for c in llm_checks:
                by_id[c.id] = _result(c, SKIP, gap="LLM checks are turned off")
            notes.append("LLM checks were skipped, so this result covers only the rule-based checks.")
        else:
            try:
                verdicts = judge(issue, llm_checks)
            except Exception as e:  # report, don't crash the gate
                verdicts = {}
                notes.append(f"LLM judge failed: {e}")
            for c in llm_checks:
                v = verdicts.get(c.id)
                if v is None:
                    by_id[c.id] = _result(c, ERROR, gap="The LLM judge returned no verdict for this check.")
                else:
                    by_id[c.id] = _result(
                        c, PASS if v["passed"] else FAIL,
                        evidence=v.get("evidence", ""), gap="" if v["passed"] else v.get("gap", ""),
                        suggestion="" if v["passed"] else (v.get("suggestion") or c.fix),
                    )

    results = [by_id[c.id] for c in applicable]
    s = score(results)
    required_failed = any(r.status in (FAIL, ERROR) and r.severity == "required" for r in results)
    passed = not required_failed and s >= config.pass_score
    return GateResult(passed=passed, score=s, results=results, notes=notes)

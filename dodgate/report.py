"""Turn a GateResult into a markdown comment (for the issue) or plain text (for a terminal)."""

from __future__ import annotations

from .checks import ERROR, FAIL, PASS, SKIP, GateResult

MARKER = "<!-- dodgate-report -->"
ICON = {PASS: "✅", FAIL: "❌", SKIP: "⏭️", ERROR: "⚠️"}


def to_markdown(gate: GateResult, title: str = "") -> str:
    out = [MARKER]
    if gate.skipped_reason:
        out.append(f"### Definition of done gate: skipped\n\n{gate.skipped_reason}")
        return "\n".join(out)

    verdict = "✅ Ready to start" if gate.passed else "❌ Needs work before an agent starts"
    out.append(f"### Definition of done gate: {verdict}")
    out.append(f"Score **{gate.score}/100**{' for _' + title + '_' if title else ''}.\n")

    failing = [r for r in gate.results if r.status in (FAIL, ERROR)]
    required = [r for r in failing if r.severity == "required"]
    recommended = [r for r in failing if r.severity != "required"]

    def block(r):
        lines = [f"**{ICON[r.status]} {r.title}** (`{r.id}`)"]
        if r.gap:
            lines.append(f"- **Missing:** {r.gap}")
        if r.evidence and r.status == FAIL:
            lines.append(f"- **Found:** {r.evidence}")
        if r.suggestion:
            sug = r.suggestion.strip()
            if "\n" in sug:
                lines.append("- **Fix:**\n\n" + "\n".join("  " + l for l in sug.splitlines()))
            else:
                lines.append(f"- **Fix:** {sug}")
        return "\n".join(lines)

    if required:
        out.append("#### Must fix")
        out += [block(r) + "\n" for r in required]
    if recommended:
        out.append("#### Should fix")
        out += [block(r) + "\n" for r in recommended]

    passed = [r for r in gate.results if r.status == PASS]
    skipped = [r for r in gate.results if r.status == SKIP]
    if passed:
        out.append("<details><summary>Passed checks (" + str(len(passed)) + ")</summary>\n")
        out += [f"- ✅ {r.title}" + (f": {r.evidence}" if r.evidence else "") for r in passed]
        out.append("\n</details>")
    if skipped:
        out.append("\nSkipped: " + ", ".join(f"{r.title} ({r.gap})" for r in skipped))
    for n in gate.notes:
        out.append(f"\n> {n}")
    out.append("\n<sub>Edit the issue and the gate runs again. Checks come from this repo's `.dodgate.yml`.</sub>")
    return "\n".join(out)


def to_text(gate: GateResult) -> str:
    if gate.skipped_reason:
        return f"SKIPPED: {gate.skipped_reason}"
    lines = [f"{'PASS' if gate.passed else 'FAIL'}  score {gate.score}/100"]
    for r in gate.results:
        tag = {PASS: "ok  ", FAIL: "FAIL", SKIP: "skip", ERROR: "ERR "}[r.status]
        lines.append(f"  [{tag}] {r.title} ({r.severity})")
        if r.status in (FAIL, ERROR):
            if r.gap:
                lines.append(f"         missing: {r.gap}")
            if r.suggestion:
                first, *rest = r.suggestion.strip().splitlines()
                lines.append(f"         fix: {first}")
                lines += [f"              {l}" for l in rest]
    lines += [f"  note: {n}" for n in gate.notes]
    return "\n".join(lines)

"""Get a GitHub issue (API, event payload, or local markdown) and split it into sections."""

from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass, field

import requests

HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
# Issue forms and hand-written issues often use a bold line as a heading.
BOLD_HEADING_RE = re.compile(r"^\*\*(.+?)\*\*:?\s*$")


def normalize(text: str) -> str:
    return re.sub(r"[^a-z0-9 ]+", "", text.lower()).strip()


@dataclass
class Section:
    heading: str
    level: int
    body: str


@dataclass
class Issue:
    title: str
    body: str
    labels: list[str] = field(default_factory=list)
    number: int | None = None
    repo: str | None = None  # owner/name
    url: str | None = None

    @property
    def text(self) -> str:
        return f"{self.title}\n\n{self.body}"

    def sections(self) -> list[Section]:
        sections: list[Section] = []
        current: Section | None = None
        lines: list[str] = []
        in_code = False
        for line in self.body.splitlines():
            if line.strip().startswith("```"):
                in_code = not in_code
            m = None if in_code else HEADING_RE.match(line)
            b = None if (in_code or m) else BOLD_HEADING_RE.match(line.strip())
            if m or b:
                if current:
                    current.body = "\n".join(lines).strip()
                    sections.append(current)
                current = Section(heading=(m.group(2) if m else b.group(1)).strip(),
                                  level=len(m.group(1)) if m else 6, body="")
                lines = []
            elif current:
                lines.append(line)
        if current:
            current.body = "\n".join(lines).strip()
            sections.append(current)
        return sections

    def find_section(self, headings: list[str]) -> Section | None:
        """First section whose heading matches any alias (case/punctuation-insensitive, prefix ok)."""
        wanted = [normalize(h) for h in headings]
        for s in self.sections():
            got = normalize(s.heading)
            if any(got == w or got.startswith(w + " ") for w in wanted):
                return s
        return None


def parse_issue_ref(ref: str) -> tuple[str, int]:
    """Accept owner/repo#123 or a github.com issue URL."""
    m = re.match(r"^([\w.-]+/[\w.-]+)#(\d+)$", ref)
    if not m:
        m = re.match(r"^https://github\.com/([\w.-]+/[\w.-]+)/issues/(\d+)", ref)
    if not m:
        raise ValueError(f"Can't read issue reference {ref!r}; use owner/repo#123 or an issue URL.")
    return m.group(1), int(m.group(2))


def _from_api_payload(data: dict, repo: str | None) -> Issue:
    return Issue(
        title=data.get("title") or "",
        body=data.get("body") or "",
        labels=[l["name"] if isinstance(l, dict) else str(l) for l in data.get("labels", [])],
        number=data.get("number"),
        repo=repo,
        url=data.get("html_url"),
    )


def fetch_issue(ref: str, token: str | None = None) -> Issue:
    repo, number = parse_issue_ref(ref)
    token = token or os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    headers = {"Accept": "application/vnd.github+json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = requests.get(f"https://api.github.com/repos/{repo}/issues/{number}", headers=headers, timeout=30)
    r.raise_for_status()
    return _from_api_payload(r.json(), repo)


def issue_from_event(path: str) -> Issue:
    with open(path, encoding="utf-8") as f:
        event = json.load(f)
    if "issue" not in event:
        raise ValueError("Event payload has no `issue` (run this on `issues` events).")
    repo = (event.get("repository") or {}).get("full_name")
    return _from_api_payload(event["issue"], repo)


def issue_from_file(path: str, labels: list[str] | None = None) -> Issue:
    """A local markdown file: first line `# Title` (optional), rest is the body."""
    with open(path, encoding="utf-8") as f:
        text = f.read()
    title, body = "", text
    first, _, rest = text.partition("\n")
    if first.startswith("# "):
        title, body = first[2:].strip(), rest
    # Optional front-matter-ish label line: `labels: bug, backend`
    m = re.match(r"^\s*labels:\s*(.+)\n", body)
    file_labels: list[str] = []
    if m:
        file_labels = [l.strip() for l in m.group(1).split(",") if l.strip()]
        body = body[m.end():]
    return Issue(title=title, body=body.strip(), labels=(labels or []) + file_labels)

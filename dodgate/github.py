"""Post the report on the issue (one comment, updated in place) and set the ready / needs-work label."""

from __future__ import annotations

import os
from urllib.parse import quote

import requests

from .report import MARKER

API = "https://api.github.com"


class GitHub:
    def __init__(self, token: str | None = None):
        token = token or os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
        if not token:
            raise RuntimeError("Set GITHUB_TOKEN to post comments or labels.")
        self.s = requests.Session()
        self.s.headers.update({"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})

    def _req(self, method: str, path: str, **kw):
        r = self.s.request(method, API + path, timeout=30, **kw)
        if r.status_code >= 400 and not (method == "DELETE" and r.status_code == 404):
            r.raise_for_status()
        return r

    def upsert_comment(self, repo: str, number: int, body: str) -> str:
        page = 1
        while True:
            r = self._req("GET", f"/repos/{repo}/issues/{number}/comments", params={"per_page": 100, "page": page})
            items = r.json()
            for c in items:
                if MARKER in (c.get("body") or ""):
                    self._req("PATCH", f"/repos/{repo}/issues/comments/{c['id']}", json={"body": body})
                    return c["html_url"]
            if len(items) < 100:
                break
            page += 1
        r = self._req("POST", f"/repos/{repo}/issues/{number}/comments", json={"body": body})
        return r.json()["html_url"]

    def set_labels(self, repo: str, number: int, add: str, remove: str) -> None:
        if remove:
            self._req("DELETE", f"/repos/{repo}/issues/{number}/labels/{quote(remove, safe='')}")
        if add:
            self._req("POST", f"/repos/{repo}/issues/{number}/labels", json={"labels": [add]})

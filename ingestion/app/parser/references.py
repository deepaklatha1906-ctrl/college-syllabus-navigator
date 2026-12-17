"""Reference and e-resource list parsing.

Entries are numbered ("1. Anton, H. ...") and often wrap over several lines.
Bullet lists and URL-only entries are handled too.
"""

from __future__ import annotations

import re

from app.models.schema import ResourceOut

ITEM_START_RE = re.compile(r"^\s*(?:(\d+)[.)]|[•●▪\-–])\s*(.*)$")
URL_RE = re.compile(r"https?://\S+")


def _merge_items(lines: list[str]) -> list[str]:
    items: list[str] = []
    for raw in lines:
        text = raw.strip()
        if not text:
            continue
        match = ITEM_START_RE.match(text)
        if match and (match.group(1) is not None or items):
            body = match.group(2).strip()
            if body:
                items.append(body)
            else:
                # Marker alone on a line: start an empty item, filled by the next line.
                items.append("")
        elif items and items[-1] != "":
            items[-1] = f"{items[-1]} {text}"
        elif items and items[-1] == "":
            items[-1] = text
        else:
            items.append(text)
    return [item.strip() for item in items if item.strip()]


def parse_references(lines: list[str]) -> list[ResourceOut]:
    resources: list[ResourceOut] = []
    for item in _merge_items(lines):
        url_match = URL_RE.search(item)
        resources.append(
            ResourceOut(
                kind="LINK" if url_match else "BOOK",
                title=item,
                url=url_match.group() if url_match else None,
            )
        )
    return resources


def parse_eresources(lines: list[str]) -> list[ResourceOut]:
    resources: list[ResourceOut] = []
    for item in _merge_items(lines):
        url_match = URL_RE.search(item)
        resources.append(
            ResourceOut(
                kind="LINK" if url_match else "OTHER",
                title=item,
                url=url_match.group() if url_match else None,
            )
        )
    return resources

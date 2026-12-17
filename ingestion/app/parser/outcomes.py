"""Course outcome (CO-PO/PSO) table parsing.

The table is laid out as loose text:

    CO1 Listen and comprehend spoken English, take and draft notes.  --- ---
    CO2 Apply vocabulary and grammar ...  PO1(3) PSO1(2) PSO3(3)

so we reconstruct rows: a line starting with COn opens a row; mapping tokens
(PO1(3), PSO2(1)) are collected; everything else is appended to the description.
"""

from __future__ import annotations

import re

from app.models.schema import CourseOutcomeOut, OutcomeMappingOut

CO_START_RE = re.compile(r"^CO\s*(\d+)\b\s*(.*)$")
MAPPING_RE = re.compile(r"(PO|PSO)\s*(\d+)\s*\(\s*(\d+)\s*\)")
SEPARATORS_RE = re.compile(r"[\s&,\-–;|]+")


def _consume_mappings(text: str, outcome: CourseOutcomeOut) -> str:
    """Add mapping tokens found in text; return the leftover description text."""
    for outcome_type, number, weight in MAPPING_RE.findall(text):
        outcome.mappings.append(
            OutcomeMappingOut(
                outcome_type=outcome_type,  # type: ignore[arg-type]
                outcome_code=f"{outcome_type}{number}",
                weight=int(weight),
            )
        )
    return MAPPING_RE.sub("", text)


def parse_outcomes(lines: list[str]) -> list[CourseOutcomeOut]:
    outcomes: list[CourseOutcomeOut] = []
    current: CourseOutcomeOut | None = None

    for raw in lines:
        text = raw.strip()
        if not text:
            continue
        start = CO_START_RE.match(text)
        if start:
            current = CourseOutcomeOut(code=f"CO{start.group(1)}", description="")
            outcomes.append(current)
            rest = _consume_mappings(start.group(2), current)
            rest = SEPARATORS_RE.sub(" ", rest).strip()
            if rest:
                current.description = rest
            continue
        if current is None:
            continue

        rest = _consume_mappings(text, current)
        residue = SEPARATORS_RE.sub("", rest)
        if not residue:
            continue  # mapping-only or separator-only line
        current.description = f"{current.description} {rest}".strip()

    for outcome in outcomes:
        # De-duplicate mappings (the same token can be extracted twice).
        seen = set()
        unique = []
        for mapping in outcome.mappings:
            key = (mapping.outcome_type, mapping.outcome_code)
            if key not in seen:
                seen.add(key)
                unique.append(mapping)
        outcome.mappings = unique

    return outcomes

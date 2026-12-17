"""Mark-scheme parsing from the 'Weightage' and 'Assessment Methodology' lines.

Formats found in the source PDF (all handled):

    Weightage: Continuous Assessment: 40%, End Semester Examinations: 60%.
    Weightage: Continuous Assessment: 100%
    Weightage: Continuous Theory Assessment: 20%, Continuous Lab Assessment: 40% ...
    Weightage: Continuous Assessment: 60%- End Semester Examinations: 40%
    Assessment Methodology: Quiz (10%), Assignments (20%), Internal Examinations (40%).
    Mandated Activities with marks: Assignments (30), Quiz (10), ...
"""

from __future__ import annotations

import re

from app.models.schema import MarkComponentOut, MarkSchemeOut

WEIGHTAGE_ITEM_RE = re.compile(r"([A-Za-z][A-Za-z /&().-]*?)\s*(?::|\s[–-])\s*(\d{1,3})\s*%")
METHOD_ITEM_RE = re.compile(r"([^,();]+?)\s*\(\s*(\d{1,3})\s*(%)?\s*\)")
MANDATED_ITEM_RE = re.compile(r"([^,();:]+?)\s*\(\s*(\d{1,3})\s*\)")

CA_MARKERS = ("continuous assessment", "continuous theory", "continuous lab")
TOP_LEVEL_MARKERS = CA_MARKERS + ("end semester",)
SUB_ITEM_PREFIX_RE = re.compile(r"^(?:\([ivx]+\)|[ivx]+[.)])(?:[.)])*\s*", re.IGNORECASE)


def _clean_name(name: str) -> str:
    cleaned = " ".join(name.split()).strip(" -–.")
    return SUB_ITEM_PREFIX_RE.sub("", cleaned).strip()


def parse_weightage(text: str) -> tuple[list[MarkComponentOut], list[MarkComponentOut]]:
    """Split 'Name: N%' items into top-level components and sub-items.

    The source mixes both in one sentence, e.g.:

        Continuous Assessment: 50% End Semester Theory Examination: 50%
        (i). Activities: 10% (ii). Internal Theory Examinations: 30%

    Top-level = continuous assessment / end-semester; the rest are sub-items.
    """
    top: list[MarkComponentOut] = []
    subs: list[MarkComponentOut] = []
    for name, value in WEIGHTAGE_ITEM_RE.findall(text):
        cleaned = _clean_name(name)
        if not cleaned:
            continue
        component = MarkComponentOut(name=cleaned, weightage=float(value))
        compact = cleaned.lower().replace(" ", "")
        if any(marker.replace(" ", "") in compact for marker in TOP_LEVEL_MARKERS):
            top.append(component)
        else:
            subs.append(component)
    return top, subs


def parse_methodology(text: str) -> list[MarkComponentOut]:
    components: list[MarkComponentOut] = []
    for name, value, percent in METHOD_ITEM_RE.findall(text):
        cleaned = _clean_name(name)
        if not cleaned or cleaned.lower() in {"marks", "activities"}:
            continue
        item = MarkComponentOut(name=cleaned)
        if percent:
            item.weightage = float(value)
        else:
            item.max_marks = float(value)
        components.append(item)

    # Some courses write items without parentheses: "Internal Assessment: 50%".
    known = {component.name.lower() for component in components}
    for name, value in WEIGHTAGE_ITEM_RE.findall(text):
        cleaned = _clean_name(name)
        if cleaned and cleaned.lower() not in known:
            components.append(MarkComponentOut(name=cleaned, weightage=float(value)))
    return components


def parse_mandated_activities(text: str) -> list[tuple[str, float]]:
    """'Assignments (30), Quiz (10)' -> [('Assignments', 30), ('Quiz', 10)]."""
    return [(_clean_name(name), float(value)) for name, value in MANDATED_ITEM_RE.findall(text)]


def build_mark_scheme(
    weightage_text: str,
    methodology_text: str,
    scheme_name: str = "Theory",
) -> MarkSchemeOut:
    """Nest sub-items and methodology components under the continuous-assessment component."""
    top, subs = parse_weightage(weightage_text)
    methodology = parse_methodology(methodology_text)

    if subs or methodology:
        ca = next(
            (c for c in top if any(marker in c.name.lower() for marker in CA_MARKERS)),
            None,
        )
        children = subs + methodology
        if ca is not None:
            ca.children.extend(children)
        elif top:
            top[0].children.extend(children)
        else:
            top.append(MarkComponentOut(name="Assessment", children=children))

    return MarkSchemeOut(name=scheme_name, components=top)


def components_sum(components: list[MarkComponentOut]) -> float:
    """Sum of the top-level weightages (used by the validator)."""
    return sum(c.weightage or 0 for c in components)

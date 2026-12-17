"""Course page parsing.

A detailed course page looks like:

    MA25C01                        <- bold code
    Applied Calculus               <- bold title
    L / T / P / C                  <- credit header
    3 / 1 / 0 / 4
    Course Objectives:             <- bold label
    Differential Calculus: ...     <- bold topic heading, content on same line
    Activities: ...
    Weightage: Continuous Assessment: 40%, End Semester Examinations: 60%.
    Assessment Methodology: ...
    References: ...
    E-resources: ...
    [CO-PO table]

Segmentation relies on bold headings (see blocks.py); fields are classified by
their label and parsed by the dedicated modules.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.models.schema import (
    ActivityOut,
    CourseOut,
    CreditInfo,
    Issue,
    MarkSchemeOut,
    UnitOut,
)
from app.parser.blocks import Block, split_blocks
from app.parser.helpers import (
    COURSE_CODE_RE,
    COURSE_CODE_WITH_TITLE_RE,
    SEMESTER_RE,
    contains_tamil,
    parse_roman,
)
from app.parser.llm_fallback import LLMFallback
from app.parser.marks import build_mark_scheme, parse_mandated_activities
from app.parser.outcomes import CO_START_RE, MAPPING_RE, parse_outcomes
from app.parser.references import parse_eresources, parse_references
from app.pdf.extract import Line

LTPC_NUM_RE = re.compile(r"^\s*\d+\s*$")
LTPC_HEADER_RE = re.compile(r"^[LTPC\s]+$")
LTPC_INLINE_RE = re.compile(r"^L\s*T\s*P\s*C\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$")
BULLET_RE = re.compile(r"^[•●▪◦○]\s*")

OUTCOME_MARKERS = {"description of co", "co", "course outcomes", "course outcome", "po", "pso"}
OUTCOME_STOP_KINDS = {"weightage", "methodology", "references", "eresources", "objective", "activity", "practical"}


@dataclass
class CourseSection:
    code: str | None
    title: str
    lines: list[Line] = field(default_factory=list)
    semester: int | None = None
    page_start: int = 0
    page_end: int = 0


def _is_course_start(line: Line) -> tuple[bool, str | None, str | None]:
    """Return (is_start, code, inline_title) for a line."""
    if not line.is_bold:
        return False, None, None
    with_title = COURSE_CODE_WITH_TITLE_RE.match(line.text)
    if with_title:
        return True, with_title.group(1), with_title.group(2).strip()
    code_only = COURSE_CODE_RE.match(line.text)
    if code_only:
        return True, code_only.group(1), None
    return False, None, None


def segment_courses(lines: list[Line]) -> list[CourseSection]:
    """Split the document into course sections, tracking semester dividers."""
    sections: list[CourseSection] = []
    current: CourseSection | None = None
    semester: int | None = None

    for line in lines:
        divider = SEMESTER_RE.match(line.text)
        if divider:
            semester = parse_roman(divider.group(1))
            if current is not None:
                sections.append(current)
                current = None
            continue

        is_start, code, inline_title = _is_course_start(line)
        if is_start:
            if current is not None:
                sections.append(current)
            current = CourseSection(
                code=code,
                title=inline_title or "",
                semester=semester,
                page_start=line.page,
                page_end=line.page,
            )
            current.lines.append(line)
        elif current is not None:
            current.lines.append(line)
            current.page_end = line.page

    if current is not None:
        sections.append(current)

    for section in sections:
        if not section.title:
            section.title = _extract_title(section.lines) or "(untitled)"
    return sections


def _extract_title(lines: list[Line]) -> str | None:
    for line in lines[1:4]:
        if line.is_bold and line.text not in {"L", "T", "P", "C"}:
            return line.text
    return None


def parse_ltpc(lines: list[Line]) -> tuple[CreditInfo | None, int]:
    """Find the L/T/P/C block; return credits and the index after it.

    The header letters are not always one per line - the source PDF also has
    "L", "T", "P C" on three lines - so headers are accumulated as tokens.
    """
    for index in range(min(15, len(lines))):
        text = lines[index].text.strip()
        inline = LTPC_INLINE_RE.match(text)
        if inline:
            values = [int(v) for v in inline.groups()]
            return CreditInfo(lecture=values[0], tutorial=values[1], practical=values[2], credits=float(values[3])), index + 1
        if not LTPC_HEADER_RE.match(text):
            continue
        header = ""
        cursor = index
        while cursor < len(lines) and LTPC_HEADER_RE.match(lines[cursor].text.strip()):
            header += lines[cursor].text
            cursor += 1
            if "".join(header.split()) == "LTPC":
                break
        if "".join(header.split()) != "LTPC":
            continue
        numbers: list[int] = []
        while len(numbers) < 4 and cursor < len(lines) and LTPC_NUM_RE.match(lines[cursor].text):
            numbers.append(int(lines[cursor].text.strip()))
            cursor += 1
        if len(numbers) == 4:
            return (
                CreditInfo(
                    lecture=numbers[0],
                    tutorial=numbers[1],
                    practical=numbers[2],
                    credits=float(numbers[3]),
                ),
                cursor,
            )
    return None, 0


def _classify(heading_lower: str) -> str:
    compact = re.sub(r"[\s\-–]", "", heading_lower)
    if heading_lower.startswith("course objective"):
        return "objective"
    if heading_lower.startswith(("suggested activities", "activities")):
        return "activity"
    if heading_lower.startswith("practical"):
        return "practical"
    if heading_lower.startswith("mandated activities"):
        return "mandated"
    if heading_lower.startswith(("weightage", "assessment weightage")):
        return "weightage"
    if heading_lower.startswith(("assessment methodology", "internal examination")):
        return "methodology"
    if heading_lower.startswith("reference"):
        return "references"
    if compact.startswith(("eresource", "ematerial")):
        return "eresources"
    if heading_lower in OUTCOME_MARKERS:
        return "outcomes"
    return "topic"


def _merge_bullets(lines: list[str]) -> list[str]:
    """Group wrapped bullet lines back into single items."""
    items: list[str] = []
    for raw in lines:
        text = raw.strip()
        if not text:
            continue
        if BULLET_RE.match(text):
            items.append(BULLET_RE.sub("", text).strip())
        elif items:
            items[-1] = f"{items[-1]} {text}".strip()
        else:
            items.append(text)
    return [item for item in items if item]


def _looks_like_outcome_block(block: Block) -> bool:
    """True while we are still inside a CO-PO table region."""
    heading = block.heading.rstrip(":").strip()
    if CO_START_RE.match(heading) or re.fullmatch(r"(?:PO|PSO)\s*\d*", heading, re.IGNORECASE):
        return True
    return any(CO_START_RE.match(line) or MAPPING_RE.search(line) for line in block.content)


def _outcome_lines_for(block: Block) -> list[str]:
    """CO rows can be bold headings themselves; mapping columns are plain lines."""
    lines: list[str] = []
    if CO_START_RE.match(block.heading.rstrip(":")):
        lines.append(block.heading)
    lines.extend(block.content)
    return lines


def _activity_from_block(block: Block, kind: str) -> ActivityOut | None:
    description = block.text
    if not description:
        return None
    activity_kind = {
        "activity": "ACTIVITY",
        "practical": "PRACTICAL",
    }.get(kind, "OTHER")
    return ActivityOut(kind=activity_kind, description=description)  # type: ignore[arg-type]


def _dedupe_activities(activities: list[ActivityOut]) -> list[ActivityOut]:
    """The same mandated activity can be listed twice (weightage block + own block)."""
    seen: set[tuple[str, float | None]] = set()
    unique: list[ActivityOut] = []
    for activity in activities:
        key = (activity.description, activity.marks)
        if key not in seen:
            seen.add(key)
            unique.append(activity)
    return unique


def parse_course_section(
    section: CourseSection,
    llm: LLMFallback | None = None,
) -> tuple[CourseOut, list[Issue]]:
    issues: list[Issue] = []
    credits, body_start = parse_ltpc(section.lines)
    if credits is None:
        issues.append(
            Issue(
                severity="warning",
                code="LTPC_UNPARSED",
                message="Could not find the L/T/P/C credit block.",
                location=f"course {section.code or section.title} (page {section.page_start})",
            )
        )
        # Body starts after the title line when the credit block is missing.
        body_start = 1 if COURSE_CODE_WITH_TITLE_RE.match(section.lines[0].text) else 2

    course = CourseOut(
        code=section.code,
        title=section.title,
        semester=section.semester,
        credits=credits or CreditInfo(),
        has_detail=True,
        page_start=section.page_start,
        page_end=section.page_end,
    )

    blocks = split_blocks(section.lines[body_start:])
    objective_lines: list[str] = []
    weightage_lines: list[str] = []
    methodology_lines: list[str] = []
    reference_lines: list[str] = []
    eresource_lines: list[str] = []
    outcome_lines: list[str] = []
    outcome_mode = False
    last_fragment = False

    for block in blocks:
        kind = _classify(block.heading_lower)
        if kind == "outcomes":
            outcome_mode = True
            outcome_lines.extend(_outcome_lines_for(block))
            continue
        if outcome_mode:
            if kind in OUTCOME_STOP_KINDS:
                # A real field starts again (CO tables are not always last).
                outcome_mode = False
            elif _looks_like_outcome_block(block):
                outcome_lines.extend(_outcome_lines_for(block))
                continue
            else:
                outcome_mode = False
        if kind == "objective":
            objective_lines.extend(block.content)
        elif kind in ("activity", "practical"):
            activity = _activity_from_block(block, kind)
            if activity is None:
                continue
            if course.units:
                course.units[-1].activities.append(activity)
            else:
                course.activities.append(activity)
        elif kind == "weightage":
            weightage_lines.extend(block.content)
        elif kind == "mandated":
            mandated_text = f"{block.heading} {' '.join(block.content)}"
            for name, marks in parse_mandated_activities(mandated_text):
                course.activities.append(
                    ActivityOut(kind="MANDATED_ACTIVITY", description=name, marks=marks)
                )
        elif kind == "methodology":
            methodology_lines.extend(block.content)
        elif kind == "references":
            reference_lines.extend(block.content)
        elif kind == "eresources":
            eresource_lines.extend(block.content)
        else:  # topic section
            title = block.heading.rstrip(":").strip()
            content = block.text or None
            if not title:
                continue
            last = course.units[-1] if course.units else None
            fragment = content is None and not block.heading.rstrip().endswith(":")
            # A bold heading that wrapped over several lines continues the
            # previous unit instead of starting a new one.
            continues = last is not None and (
                last.title.rstrip().endswith(("–", "-"))
                or (last.title.rstrip().endswith(",") and not block.heading.rstrip().endswith(":"))
                or (last_fragment and not re.match(r"^\(?[A-Za-z0-9]+[.)]", title))
            )
            if continues and last is not None:
                last.title = f"{last.title} {title}".strip()
                if content:
                    last.content = f"{last.content or ''} {content}".strip()
                last_fragment = fragment
                continue
            course.units.append(
                UnitOut(
                    ordinal=len(course.units) + 1,
                    title=title,
                    content=content,
                    language="ta" if contains_tamil(f"{title} {content or ''}") else "en",
                )
            )
            last_fragment = fragment

    course.objectives = _merge_bullets(objective_lines)

    weightage_text = " ".join(weightage_lines)
    methodology_text = " ".join(methodology_lines)
    if weightage_lines or methodology_lines:
        scheme = build_mark_scheme(weightage_text, methodology_text)
        if scheme.components:
            course.mark_schemes.append(scheme)
            if "mandated activities" in weightage_text.lower():
                mandated_text = weightage_text[weightage_text.lower().index("mandated activities") :]
                for name, marks in parse_mandated_activities(mandated_text):
                    course.activities.append(
                        ActivityOut(kind="MANDATED_ACTIVITY", description=name, marks=marks)
                    )
        else:
            issues.append(
                Issue(
                    severity="warning",
                    code="MARKS_UNPARSED",
                    message="Mark scheme heading found but no components could be parsed.",
                    location=f"course {course.code or course.title}",
                )
            )
            if llm is not None and llm.enabled:
                repaired = llm.repair_marks(course.code, weightage_text + " " + methodology_text)
                if repaired:
                    course.mark_schemes.append(MarkSchemeOut(name="Theory", components=repaired))
                    issues.append(
                        Issue(
                            severity="info",
                            code="LLM_FALLBACK_USED",
                            message="Mark scheme repaired by the LLM fallback; please review.",
                            location=f"course {course.code or course.title}",
                        )
                    )

    course.resources.extend(parse_references(reference_lines))
    course.resources.extend(parse_eresources(eresource_lines))
    course.outcomes = parse_outcomes(outcome_lines)
    course.activities = _dedupe_activities(course.activities)

    if not course.units:
        issues.append(
            Issue(
                severity="warning",
                code="NO_UNITS",
                message="Detailed course page has no topic sections.",
                location=f"course {course.code or course.title} (page {section.page_start})",
            )
        )
        if llm is not None and llm.enabled:
            raw = " ".join(line.text for line in section.lines)
            repaired_units = llm.repair_units(course.code, raw)
            if repaired_units:
                course.units = repaired_units
                issues.append(
                    Issue(
                        severity="info",
                        code="LLM_FALLBACK_USED",
                        message="Topic sections recovered by the LLM fallback; please review.",
                        location=f"course {course.code or course.title}",
                    )
                )

    return course, issues

"""Curriculum-table parsing.

The first pages of the PDF contain one ruled table per semester (or several
semesters per page). Each table has a header row with "Course Code" /
"Course Name" and rows shaped like:

    ['1.', 'MA25C01', 'Applied Calculus', 'T', '3-1-0', '4', '4', 'BS']

We keep the raw course type/category strings ("T", "LIT", "ES (PC)"...) because
mapping them to the app's enums is a database concern, not a parsing one.
"""

from __future__ import annotations

import re

from app.models.schema import CurriculumCourse, Issue, ProgrammeInfo, SemesterOut
from app.parser.helpers import (
    SEMESTER_RE,
    clean_cell,
    parse_ltp,
    parse_number,
    parse_roman,
)

TOTAL_ROW_RE = re.compile(r"^Total\s+Credits", re.IGNORECASE)


def _is_curriculum_table(table: list[list[str | None]]) -> bool:
    header = " ".join(clean_cell(cell) or "" for row in table[:4] for cell in row)
    return "Course Name" in header and "Code" in header


def _semester_from_header(row: list[str | None]) -> int | None:
    for cell in row:
        if not cell:
            continue
        match = SEMESTER_RE.match(cell.replace("\n", " "))
        if match:
            return parse_roman(match.group(1))
    return None


def parse_curriculum_tables(
    tables: list[tuple[int, list[list[str | None]]]],
) -> tuple[list[SemesterOut], dict[int, dict[str, float | None]], list[Issue]]:
    """Return semesters, printed totals per semester, and issues."""
    semesters: dict[int, SemesterOut] = {}
    totals: dict[int, dict[str, float | None]] = {}
    issues: list[Issue] = []
    current: int | None = None
    seen_total = False

    for page_no, table in tables:
        if not _is_curriculum_table(table):
            continue
        for row in table:
            cells = [clean_cell(c) for c in row]
            header_semester = _semester_from_header(row)
            if header_semester is not None:
                if header_semester != current:
                    current = header_semester
                    seen_total = False
                    semesters.setdefault(current, SemesterOut(number=current))
                # A repeated header for the same semester continues an
                # Honours/Minor block - keep skipping its optional rows.
                continue
            if current is None:
                continue
            # Header rows: ["S. No.", "Course Code", ...] - only check the
            # first two cells so a course titled "... Course ..." is kept.
            if any(c and re.search(r"\bCourse\b", c) for c in cells[:2]):
                continue
            first = cells[0] or ""
            if TOTAL_ROW_RE.match(first):
                # Columns: TCP total then credits total.
                totals[current] = {
                    "contact_periods": parse_number(cells[5] if len(cells) > 5 else None),
                    "credits": parse_number(cells[6] if len(cells) > 6 else None),
                }
                # Honours/Minor blocks follow the total row; they are optional
                # tracks, not part of the core semester, so skip until the next
                # semester header.
                seen_total = True
                continue
            if seen_total:
                continue

            title = cells[2]
            if not title:
                continue
            # pdfplumber sometimes splits a justified code cell into
            # "M A25C07"; codes never contain spaces.
            code = re.sub(r"\s+", "", cells[1]) if cells[1] else None
            ltp = parse_ltp(cells[4])
            if cells[4] and ltp is None:
                issues.append(
                    Issue(
                        severity="warning",
                        code="CURRICULUM_LTP_UNPARSED",
                        message=f"Could not parse L-T-P value {cells[4]!r} for {title!r}.",
                        location=f"page {page_no}",
                    )
                )
            lecture, tutorial, practical = ltp or (0, 0, 0)
            semesters[current].courses.append(
                CurriculumCourse(
                    code=code,
                    title=title,
                    course_type=cells[3],
                    category=cells[7] if len(cells) > 7 else None,
                    lecture=lecture,
                    tutorial=tutorial,
                    practical=practical,
                    contact_periods=int(parse_number(cells[5])) if parse_number(cells[5]) is not None else None,
                    credits=parse_number(cells[6]),
                    semester=current,
                )
            )

    return [semesters[k] for k in sorted(semesters)], totals, issues


def parse_programme_info(lines: list[str]) -> ProgrammeInfo:
    """Extract programme/regulation/university from the cover pages."""
    info = ProgrammeInfo()
    for text in lines:
        upper = text.upper()
        if info.university is None and "ANNA UNIVERSITY" in upper:
            info.university = "Anna University, Chennai"
        if info.programme is None and re.match(r"^Programme\s*:", text, re.IGNORECASE):
            info.programme = text.split(":", 1)[1].strip()
        if info.department is None:
            match = re.match(r"^Department\s+of\s+(.+)$", text, re.IGNORECASE)
            if match:
                info.department = match.group(1).strip()
        if info.regulation_year is None:
            match = re.match(r"^Regulations?\s*:\s*(\d{4})", text, re.IGNORECASE)
            if match:
                info.regulation_year = int(match.group(1))
    return info

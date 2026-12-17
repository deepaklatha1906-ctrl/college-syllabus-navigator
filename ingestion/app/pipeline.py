"""Pipeline orchestration: PDF -> normalized syllabus JSON."""

from __future__ import annotations

from pathlib import Path

from app.models.schema import (
    CourseOut,
    CurriculumCourse,
    DocumentInfo,
    Issue,
    NormalizedSyllabus,
    SemesterOut,
)
from app.parser.course import parse_course_section, segment_courses
from app.parser.curriculum import parse_curriculum_tables, parse_programme_info
from app.parser.llm_fallback import LLMClient, LLMFallback
from app.pdf.extract import extract_document
from app.validate import validate_syllabus

PARSER_VERSION = "0.1.0"


def merge_courses(courses: list[CourseOut], issues: list[Issue]) -> list[CourseOut]:
    """Merge repeated course pages (e.g. Tamil + English versions of one course)."""
    merged: dict[str, CourseOut] = {}
    order: list[str] = []
    for course in courses:
        key = course.code or f"title:{course.title}"
        existing = merged.get(key)
        if existing is None:
            merged[key] = course
            order.append(key)
            continue
        offset = len(existing.units)
        for unit in course.units:
            unit.ordinal = offset + unit.ordinal
            existing.units.append(unit)
        existing.objectives = list(dict.fromkeys(existing.objectives + course.objectives))
        existing.resources.extend(course.resources)
        existing.activities.extend(course.activities)
        existing.outcomes.extend(course.outcomes)
        if not existing.mark_schemes:
            existing.mark_schemes = course.mark_schemes
        if course.page_end:
            existing.page_end = max(existing.page_end or 0, course.page_end)
        issues.append(
            Issue(
                severity="info",
                code="COURSE_PAGE_MERGED",
                message=(
                    f"Course {key} appears on multiple pages "
                    f"({existing.page_start}-{course.page_start}); content merged."
                ),
            )
        )
    return [merged[key] for key in order]


def _find_table_row(
    course: CourseOut, semesters: list[SemesterOut]
) -> CurriculumCourse | None:
    if not course.code:
        return None
    for semester in semesters:
        if course.semester is not None and semester.number != course.semester:
            continue
        for row in semester.courses:
            if row.code == course.code:
                return row
    return None


def enrich_from_curriculum(
    courses: list[CourseOut], semesters: list[SemesterOut], issues: list[Issue]
) -> None:
    """Fill course type/category from the curriculum table and flag mismatches."""
    for course in courses:
        label = f"course {course.code or course.title}"
        row = _find_table_row(course, semesters)
        if row is None:
            issues.append(
                Issue(
                    severity="warning",
                    code="COURSE_NOT_IN_CURRICULUM",
                    message="Course page has no matching row in the semester curriculum tables.",
                    location=label,
                )
            )
            continue
        course.course_type = row.course_type
        course.category = row.category
        if row.credits is not None and course.credits.credits and row.credits != course.credits.credits:
            issues.append(
                Issue(
                    severity="warning",
                    code="CREDITS_MISMATCH",
                    message=(
                        f"Detailed page says {course.credits.credits:g} credits, "
                        f"curriculum table says {row.credits:g}."
                    ),
                    location=label,
                )
            )
        table_ltp = (row.lecture, row.tutorial, row.practical)
        page_ltp = (course.credits.lecture, course.credits.tutorial, course.credits.practical)
        if page_ltp != (0, 0, 0) and table_ltp != page_ltp:
            issues.append(
                Issue(
                    severity="warning",
                    code="LTP_MISMATCH",
                    message=f"Detailed page L-T-P {page_ltp} differs from curriculum table {table_ltp}.",
                    location=label,
                )
            )


def run_pipeline(pdf_path: Path, llm_client: LLMClient | None = None) -> NormalizedSyllabus:
    document = extract_document(pdf_path)

    cover_lines = [line.text for line in document.lines if line.page <= 2]
    programme = parse_programme_info(cover_lines)

    semesters, printed_totals, issues = parse_curriculum_tables(document.tables)

    sections = segment_courses(document.lines)
    llm = LLMFallback(llm_client) if llm_client is not None else None

    parsed_courses: list[CourseOut] = []
    for section in sections:
        course, course_issues = parse_course_section(section, llm)
        parsed_courses.append(course)
        issues.extend(course_issues)

    courses = merge_courses(parsed_courses, issues)
    enrich_from_curriculum(courses, semesters, issues)

    syllabus = NormalizedSyllabus(
        document=DocumentInfo(
            file_name=pdf_path.name,
            page_count=document.page_count,
            parser_version=PARSER_VERSION,
        ),
        programme=programme,
        semesters=semesters,
        courses=sorted(courses, key=lambda c: (c.page_start or 0)),
        issues=issues,
    )
    syllabus.issues.extend(validate_syllabus(syllabus, printed_totals))
    return syllabus

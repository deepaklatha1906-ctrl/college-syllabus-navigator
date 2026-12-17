"""Cross-checks on the normalized syllabus.

Problems are reported as issues (never raised) so the admin review screen can
show them next to the parsed content. Codes are stable and machine-readable.
"""

from __future__ import annotations

from app.models.schema import Issue, MarkSchemeOut, NormalizedSyllabus, SemesterOut

MARKS_TOLERANCE = 0.5


def _num(value: float | None) -> float:
    return value or 0.0


def validate_semester_totals(
    semesters: list[SemesterOut],
    printed_totals: dict[int, dict[str, float | None]],
) -> list[Issue]:
    """The printed 'Total Credits' row must match the sum of the course rows."""
    issues: list[Issue] = []
    for semester in semesters:
        printed = printed_totals.get(semester.number)
        if not printed:
            continue
        credits = sum(_num(course.credits) for course in semester.courses)
        periods = sum(course.contact_periods or 0 for course in semester.courses)
        if printed.get("credits") is not None and abs(credits - printed["credits"]) > MARKS_TOLERANCE:
            issues.append(
                Issue(
                    severity="error",
                    code="SEMESTER_CREDITS_MISMATCH",
                    message=(
                        f"Semester {semester.number}: course rows sum to {credits:g} credits "
                        f"but the table prints {printed['credits']:g}."
                    ),
                )
            )
        if printed.get("contact_periods") is not None and abs(periods - printed["contact_periods"]) > MARKS_TOLERANCE:
            issues.append(
                Issue(
                    severity="warning",
                    code="SEMESTER_PERIODS_MISMATCH",
                    message=(
                        f"Semester {semester.number}: course rows sum to {periods} contact periods "
                        f"but the table prints {printed['contact_periods']:g}."
                    ),
                )
            )
    return issues


def validate_mark_scheme(course_label: str, scheme: MarkSchemeOut) -> list[Issue]:
    issues: list[Issue] = []
    top = [_num(component.weightage) for component in scheme.components]
    if any(component.weightage is not None for component in scheme.components):
        total = sum(top)
        if abs(total - 100) > MARKS_TOLERANCE:
            issues.append(
                Issue(
                    severity="warning",
                    code="MARKS_TOTAL",
                    message=f"{scheme.name} components sum to {total:g}% (expected 100%).",
                    location=course_label,
                )
            )
    for component in scheme.components:
        weights = [child.weightage for child in component.children]
        if weights and all(weight is not None for weight in weights):
            total = sum(weight or 0 for weight in weights)
            parent_weight = component.weightage or 0
            # Component percentages are relative in some courses (sum 100)
            # and absolute in others (sum == the parent's own weightage).
            if abs(total - 100) > MARKS_TOLERANCE and abs(total - parent_weight) > MARKS_TOLERANCE:
                issues.append(
                    Issue(
                        severity="warning",
                        code="MARKS_COMPONENT_TOTAL",
                        message=(
                            f"'{component.name}' sub-components sum to {total:g}% "
                            f"(expected 100% or {parent_weight:g}%)."
                        ),
                        location=course_label,
                    )
                )
    return issues


def validate_coverage(syllabus: NormalizedSyllabus) -> list[Issue]:
    """Report which curriculum courses have no detailed syllabus pages."""
    detailed = {(course.semester, course.code) for course in syllabus.courses if course.code}
    issues: list[Issue] = []
    for semester in syllabus.semesters:
        missing: list[str] = []
        for row in semester.courses:
            if (row.credits or 0) <= 0:
                continue  # zero-credit rows (NCC/NSS...) are not real courses
            if row.code and (semester.number, row.code) in detailed:
                continue
            missing.append(row.title)
        if missing:
            preview = ", ".join(missing[:4])
            issues.append(
                Issue(
                    severity="info",
                    code="COURSE_DETAIL_MISSING",
                    message=(
                        f"Semester {semester.number}: {len(missing)} course(s) listed in the curriculum "
                        f"table have no detailed syllabus pages ({preview}{'...' if len(missing) > 4 else ''})."
                    ),
                )
            )
    return issues


def validate_syllabus(
    syllabus: NormalizedSyllabus,
    printed_totals: dict[int, dict[str, float | None]],
) -> list[Issue]:
    issues = validate_semester_totals(syllabus.semesters, printed_totals)
    for course in syllabus.courses:
        label = f"course {course.code or course.title}"
        for scheme in course.mark_schemes:
            issues.extend(validate_mark_scheme(label, scheme))
        if course.semester is None:
            issues.append(
                Issue(
                    severity="warning",
                    code="COURSE_SEMESTER_UNKNOWN",
                    message="Course page is not under any semester divider.",
                    location=label,
                )
            )
    issues.extend(validate_coverage(syllabus))
    return issues

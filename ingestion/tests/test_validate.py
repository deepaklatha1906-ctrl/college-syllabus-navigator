"""Unit tests for the cross-check validators."""

from app.models.schema import (
    CourseOut,
    CurriculumCourse,
    DocumentInfo,
    MarkComponentOut,
    MarkSchemeOut,
    NormalizedSyllabus,
    ProgrammeInfo,
    SemesterOut,
)
from app.validate import validate_coverage, validate_mark_scheme, validate_semester_totals


def row(**overrides) -> CurriculumCourse:
    values = {
        "code": "MA25C01",
        "title": "Applied Calculus",
        "semester": 1,
        "credits": 4.0,
        "contact_periods": 4,
    }
    values.update(overrides)
    return CurriculumCourse(**values)


def test_semester_totals_match():
    semesters = [SemesterOut(number=1, courses=[row(), row(code="EN25C01", title="English", credits=2.0, contact_periods=2)])]
    issues = validate_semester_totals(semesters, {1: {"credits": 6.0, "contact_periods": 6.0}})
    assert issues == []


def test_semester_credits_mismatch():
    issues = validate_semester_totals([SemesterOut(number=1, courses=[row()])], {1: {"credits": 5.0, "contact_periods": 4.0}})
    assert [issue.code for issue in issues] == ["SEMESTER_CREDITS_MISMATCH"]
    assert issues[0].severity == "error"


def test_semester_periods_mismatch():
    issues = validate_semester_totals([SemesterOut(number=1, courses=[row()])], {1: {"credits": 4.0, "contact_periods": 9.0}})
    assert [issue.code for issue in issues] == ["SEMESTER_PERIODS_MISMATCH"]


def test_mark_scheme_total_must_be_100():
    scheme = MarkSchemeOut(
        name="Theory",
        components=[
            MarkComponentOut(name="Continuous Assessment", weightage=40),
            MarkComponentOut(name="End Semester Examinations", weightage=50),
        ],
    )
    codes = [issue.code for issue in validate_mark_scheme("course X", scheme)]
    assert "MARKS_TOTAL" in codes


def test_mark_scheme_children_can_be_relative_or_absolute():
    relative = MarkSchemeOut(
        name="Theory",
        components=[
            MarkComponentOut(
                name="Continuous Assessment",
                weightage=40,
                children=[MarkComponentOut(name="A", weightage=20), MarkComponentOut(name="B", weightage=80)],
            ),
            MarkComponentOut(name="End Semester Examinations", weightage=60),
        ],
    )
    assert validate_mark_scheme("c", relative) == []

    absolute = MarkSchemeOut(
        name="Theory",
        components=[
            MarkComponentOut(
                name="Continuous Assessment",
                weightage=50,
                children=[MarkComponentOut(name="A", weightage=10), MarkComponentOut(name="B", weightage=40)],
            ),
            MarkComponentOut(name="End Semester Examinations", weightage=50),
        ],
    )
    assert validate_mark_scheme("c", absolute) == []

    wrong = MarkSchemeOut(
        name="Theory",
        components=[
            MarkComponentOut(
                name="Continuous Assessment",
                weightage=50,
                children=[MarkComponentOut(name="A", weightage=10), MarkComponentOut(name="B", weightage=10)],
            ),
            MarkComponentOut(name="End Semester Examinations", weightage=50),
        ],
    )
    assert [issue.code for issue in validate_mark_scheme("c", wrong)] == ["MARKS_COMPONENT_TOTAL"]


def test_coverage_flags_courses_without_detail():
    syllabus = NormalizedSyllabus(
        document=DocumentInfo(file_name="x.pdf", page_count=1, parser_version="0.1.0"),
        programme=ProgrammeInfo(),
        semesters=[
            SemesterOut(
                number=1,
                courses=[row(code="A"), row(code="B", title="No Detail Page", credits=3.0)],
            )
        ],
        courses=[CourseOut(code="A", title="Course A", semester=1)],
    )
    issues = validate_coverage(syllabus)
    assert len(issues) == 1
    assert issues[0].code == "COURSE_DETAIL_MISSING"
    assert "No Detail Page" in issues[0].message

"""Integration test: the full pipeline against the real syllabus PDF.

This is the end-to-end contract check - extraction, curriculum tables, course
pages, marks, outcomes and validation on the actual 88-page document.
"""

from pathlib import Path

from app.pipeline import run_pipeline


def test_full_pdf_parses(pdf_path: Path):
    syllabus = run_pipeline(pdf_path)

    # Document + programme metadata
    assert syllabus.document.page_count == 88
    assert syllabus.document.file_name == "B.Tech. AI and DS.pdf"
    assert syllabus.programme.university == "Anna University, Chennai"
    assert syllabus.programme.regulation_year == 2025
    assert "Artificial Intelligence and Data Science" in (syllabus.programme.programme or "")

    # Curriculum tables: 8 semesters, programme total of 167 credits
    assert [s.number for s in syllabus.semesters] == list(range(1, 9))
    assert sum(len(s.courses) for s in syllabus.semesters) >= 50
    programme_credits = sum(c.credits or 0 for s in syllabus.semesters for c in s.courses)
    assert programme_credits == 167

    # Detailed course pages (semesters I-IV in this document)
    assert len(syllabus.courses) == 36
    assert all(course.units for course in syllabus.courses)

    by_code = {course.code: course for course in syllabus.courses}

    # A fully structured theory course
    calculus = by_code["MA25C01"]
    assert calculus.semester == 1
    assert calculus.credits.credits == 4
    assert [unit.title for unit in calculus.units] == [
        "Differential Calculus",
        "Functions of Several Variables",
        "Integral Calculus",
        "Multiple Integrals",
    ]
    assert calculus.units[0].activities, "Activities are attached to their topic"
    scheme = calculus.mark_schemes[0]
    assert scheme.components[0].name == "Continuous Assessment"
    assert scheme.components[0].weightage == 40
    assert sum(component.weightage or 0 for component in scheme.components) == 100
    assert len(calculus.outcomes) >= 4
    assert calculus.outcomes[0].code == "CO1"

    # Bilingual merge: Tamil and English pages of the same course
    tamil = by_code["UC25H01"]
    assert {unit.language for unit in tamil.units} == {"ta", "en"}

    # Validation ran without hard failures
    assert [issue for issue in syllabus.issues if issue.severity == "error"] == []
    codes = {issue.code for issue in syllabus.issues}
    assert "COURSE_DETAIL_MISSING" in codes  # semesters V-VIII only exist as tables

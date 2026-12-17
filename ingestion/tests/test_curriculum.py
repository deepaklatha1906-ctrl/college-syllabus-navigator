"""Unit tests for curriculum-table parsing using real rows from page 2."""

from app.parser.curriculum import parse_curriculum_tables, parse_programme_info

PAGE_2_TABLE = [
    ["Semester – I", "", "", "", "", "", "", ""],
    ["S.", "Course", "Course Name", "Course", "Periods/ Week", "", "Credits", "Category"],
    ["No.", "Code", "", "Type", "L-T-P", "TCP", "", ""],
    ["1.", "MA25C01", "Applied Calculus", "T", "3-1-0", "4", "4", "BS"],
    ["2.", "EN25C01", "English Essentials – I", "T", "2-0-0", "2", "2", "HUM"],
    ["3.", "UC25H01", "தமிழர ்மரபு / Heritage of\nTamils", "T", "1-0-0", "1", "1", "HUM"],
    ["4.", "PH25C01", "Applied Physics – I", "LIT", "2-0-2", "4", "3", "BS"],
    ["9.", "", "Life Skills for Engineers – I", "---", "1-0-2", "3", "1", "HUM"],
    ["11.", "", "NCC / NSS / NSO / YRC", "---", "---", "---", "---", "---"],
    ["Total Credits", "", "", "", "", "34", "23", ""],
    # Honours block after the total must be skipped.
    ["1.", "", "Capstone Design Project - Level I", "CDP", "0-0-12", "12", "6", "SD"],
]


def test_semester_table_rows():
    semesters, totals, issues = parse_curriculum_tables([(2, PAGE_2_TABLE)])
    assert len(semesters) == 1
    semester = semesters[0]
    assert semester.number == 1
    assert len(semester.courses) == 6
    first = semester.courses[0]
    assert (first.code, first.title, first.course_type, first.credits) == (
        "MA25C01",
        "Applied Calculus",
        "T",
        4.0,
    )
    assert (first.lecture, first.tutorial, first.practical) == (3, 1, 0)
    # Rows without codes are kept (skill courses).
    assert semester.courses[4].code is None
    assert semester.courses[4].title == "Life Skills for Engineers – I"
    assert totals[1] == {"contact_periods": 34.0, "credits": 23.0}
    assert issues == []


def test_code_split_by_spaces_is_rejoined():
    table = [
        ["Semester – IV", "", "", "", "", "", "", ""],
        ["S.No.", "Course Code", "Course Name", "Type", "L-T-P", "TCP", "Credits", "Category"],
        ["1.", "M A25C07", "Probability and Statistics", "T", "3-1-0", "4", "4", "BS"],
    ]
    semesters, _, _ = parse_curriculum_tables([(4, table)])
    assert semesters[0].courses[0].code == "MA25C07"


def test_ltp_warning_for_unparsable_value():
    table = [
        ["Semester – I", "", "", "", "", "", "", ""],
        ["S.No.", "Course Code", "Course Name", "Type", "L-T-P", "TCP", "Credits", "Category"],
        ["1.", "XX1", "Weird Course", "T", "n/a", "4", "4", "BS"],
    ]
    _, _, issues = parse_curriculum_tables([(2, table)])
    assert issues and issues[0].code == "CURRICULUM_LTP_UNPARSED"


def test_programme_info_from_cover():
    info = parse_programme_info(
        [
            "ANNA UNIVERSITY, CHENNAI",
            "Programme: B.Tech., Artificial Intelligence and Data Science",
            "Regulations: 2025",
        ]
    )
    assert info.university == "Anna University, Chennai"
    assert info.programme == "B.Tech., Artificial Intelligence and Data Science"
    assert info.regulation_year == 2025
    assert info.department is None


def test_programme_info_department_line():
    info = parse_programme_info(
        ["Department of Computer Science and Engineering", "Programme: B.Tech. CSE", "Regulations: 2024"]
    )
    assert info.department == "Computer Science and Engineering"
    assert info.regulation_year == 2024

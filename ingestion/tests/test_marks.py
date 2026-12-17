"""Unit tests for mark-scheme parsing (every notation found in the source PDF)."""

from app.parser.marks import (
    build_mark_scheme,
    parse_mandated_activities,
    parse_methodology,
    parse_weightage,
)


def test_weightage_simple():
    top, subs = parse_weightage("Continuous Assessment: 40%, End Semester Examinations: 60%.")
    assert [(c.name, c.weightage) for c in top] == [
        ("Continuous Assessment", 40.0),
        ("End Semester Examinations", 60.0),
    ]
    assert subs == []


def test_weightage_no_space_between_words():
    top, _ = parse_weightage("ContinuousAssessment: 40%, End Semester Examinations: 60%")
    assert [c.weightage for c in top] == [40.0, 60.0]


def test_weightage_dash_separator():
    top, _ = parse_weightage("Continuous Assessment: 60%- End Semester Examinations: 40%")
    assert [c.weightage for c in top] == [60.0, 40.0]


def test_weightage_sub_items_are_not_top_level():
    text = (
        "Continuous Assessment: 50% End Semester Theory Examination: 50% "
        "(i). Activities: 10% (ii). Internal Theory Examinations: 30%"
    )
    top, subs = parse_weightage(text)
    assert [c.weightage for c in top] == [50.0, 50.0]
    assert [(c.name, c.weightage) for c in subs] == [
        ("Activities", 10.0),
        ("Internal Theory Examinations", 30.0),
    ]


def test_weightage_continuous_only():
    top, _ = parse_weightage("Continuous Assessment: 100%")
    assert len(top) == 1
    assert top[0].weightage == 100.0


def test_methodology_percentages():
    components = parse_methodology("Quiz (10%), Assignments (20%), Internal Examinations (40%).")
    assert [(c.name, c.weightage) for c in components] == [
        ("Quiz", 10.0),
        ("Assignments", 20.0),
        ("Internal Examinations", 40.0),
    ]


def test_methodology_marks_without_percent():
    components = parse_methodology("Assignments (30), Quiz (10)")
    assert [(c.name, c.max_marks) for c in components] == [("Assignments", 30.0), ("Quiz", 10.0)]


def test_methodology_colon_item_fallback():
    components = parse_methodology("Quiz (5%) & Internal Assessment: 50%")
    names = {c.name: c.weightage for c in components}
    assert names == {"Quiz": 5.0, "Internal Assessment": 50.0}


def test_mark_scheme_nests_methodology_under_ca():
    scheme = build_mark_scheme(
        "Continuous Assessment: 40%, End Semester Examinations: 60%",
        "Quiz (10%), Assignments (30%)",
    )
    ca, ese = scheme.components
    assert ca.name == "Continuous Assessment"
    assert [c.name for c in ca.children] == ["Quiz", "Assignments"]
    assert ese.children == []


def test_mark_scheme_without_weightage_keeps_methodology():
    scheme = build_mark_scheme("", "Quiz (10%), Assignments (30%)")
    assert scheme.components[0].name == "Assessment"
    assert len(scheme.components[0].children) == 2


def test_mandated_activities():
    items = parse_mandated_activities(
        "Mandated Activities with marks: Assignments (30), Quiz (10), Project based learning (25)"
    )
    assert items == [("Assignments", 30.0), ("Quiz", 10.0), ("Project based learning", 25.0)]

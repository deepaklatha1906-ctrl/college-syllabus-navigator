"""Unit tests for line/block segmentation and L-T-P-C parsing."""

from app.parser.blocks import split_blocks
from app.parser.course import parse_ltpc
from tests.conftest import make_line, make_mixed_line


def test_bold_detection_and_heading_text():
    line = make_mixed_line("Differential Calculus:", "Functions, graph of functions")
    assert line.is_bold
    assert line.heading_text == "Differential Calculus:"
    assert line.text == "Differential Calculus: Functions, graph of functions"


def test_regular_line_is_not_bold():
    line = make_line("Limit of a function, Continuity")
    assert not line.is_bold


def test_split_blocks_keeps_inline_content():
    lines = [
        make_line("MA25C01", bold=True),
        make_line("Applied Calculus", bold=True),
        make_line("L"),
        make_line("T"),
        make_line("P C"),
        make_line("3"),
        make_line("1"),
        make_line("0"),
        make_line("4"),
        make_line("Course Objectives:", bold=True),
        make_line("To model engineering problems."),
        make_mixed_line("Differential Calculus:", "Functions and limits."),
        make_line("More limits."),
        make_line("Activities:", bold=True),
        make_line("Visualise functions."),
    ]
    blocks = split_blocks(lines[9:])
    assert [b.heading for b in blocks] == [
        "Course Objectives:",
        "Differential Calculus:",
        "Activities:",
    ]
    assert blocks[1].content == ["Functions and limits.", "More limits."]


def test_parse_ltpc_separate_lines():
    lines = [make_line("Code", bold=True), make_line("Title", bold=True), *map(make_line, ["L", "T", "P", "C", "2", "0", "2", "3"])]
    credits, start = parse_ltpc(lines)
    assert credits is not None
    assert (credits.lecture, credits.tutorial, credits.practical, credits.credits) == (2, 0, 2, 3)
    assert start == 10


def test_parse_ltpc_combined_header_line():
    # Real-world quirk: "P C" on one line.
    lines = [make_line("Code", bold=True), *map(make_line, ["L", "T", "P C", "3", "0", "2", "4"])]
    credits, _ = parse_ltpc(lines)
    assert credits is not None
    assert (credits.lecture, credits.tutorial, credits.practical, credits.credits) == (3, 0, 2, 4)


def test_parse_ltpc_inline():
    lines = [make_line("Code", bold=True), make_line("L T P C 3 1 0 4")]
    credits, _ = parse_ltpc(lines)
    assert credits is not None
    assert credits.credits == 4


def test_parse_ltpc_missing():
    credits, start = parse_ltpc([make_line("Code", bold=True), make_line("Title", bold=True)])
    assert credits is None
    assert start == 0

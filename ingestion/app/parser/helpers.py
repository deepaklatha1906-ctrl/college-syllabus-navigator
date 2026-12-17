"""Small shared parsing helpers."""

from __future__ import annotations

import re

ROMAN_TO_INT = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8}

COURSE_CODE_RE = re.compile(r"^\s*([A-Z]{2}\d{2}[A-Z]?\d{2,3})\s*$")
COURSE_CODE_WITH_TITLE_RE = re.compile(r"^\s*([A-Z]{2}\d{2}[A-Z]?\d{2,3})\s+(\S.*)$")
NUMBER_RE = re.compile(r"-?\d+(?:\.\d+)?")
LTP_RE = re.compile(r"^\s*(\d+)\s*-\s*(\d+)\s*-\s*(\d+)\s*$")
SEMESTER_RE = re.compile(r"^\s*Semester\s*[-–]?\s*([IVX]+)\s*$", re.IGNORECASE)

TAMIL_RANGE = re.compile(r"[\u0B80-\u0BFF]")


def parse_roman(value: str) -> int | None:
    return ROMAN_TO_INT.get(value.strip().upper())


def parse_number(value: str | None) -> float | None:
    """First number in a cell ('4', '3-1-0' -> 3, '---' -> None)."""
    if not value:
        return None
    match = NUMBER_RE.search(value)
    return float(match.group()) if match else None


def parse_ltp(value: str | None) -> tuple[int, int, int] | None:
    if not value:
        return None
    match = LTP_RE.match(value)
    if not match:
        return None
    return int(match.group(1)), int(match.group(2)), int(match.group(3))


def clean_cell(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(value.replace("\n", " ").split())
    if not cleaned or set(cleaned) <= {"-", "–", " "}:
        return None
    return cleaned


def contains_tamil(text: str | None) -> bool:
    return bool(text and TAMIL_RANGE.search(text))

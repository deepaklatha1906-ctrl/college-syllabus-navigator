"""Shared test helpers: build Line objects without touching a real PDF."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.pdf.extract import Line, Span

REPO_ROOT = Path(__file__).resolve().parents[2]
PDF_PATH = REPO_ROOT / "data" / "B.Tech. AI and DS.pdf"


def make_line(text: str, bold: bool = False, page: int = 1, index: int = 0) -> Line:
    return Line(
        page=page,
        index=index,
        spans=(Span(text=text, bold=bold, size=12.0, font="Arial-BoldMT" if bold else "ArialMT"),),
    )


def make_mixed_line(heading: str, rest: str, page: int = 1, index: int = 0) -> Line:
    """A line that starts with a bold heading and continues with regular text."""
    return Line(
        page=page,
        index=index,
        spans=(
            Span(text=heading, bold=True, size=12.0, font="Arial-BoldMT"),
            Span(text=f" {rest}", bold=False, size=12.0, font="ArialMT"),
        ),
    )


@pytest.fixture(scope="session")
def pdf_path() -> Path:
    if not PDF_PATH.is_file():
        pytest.skip(f"source PDF not available at {PDF_PATH}")
    return PDF_PATH


class FakeLLMClient:
    """Deterministic stand-in for OpenRouter in tests."""

    def __init__(self, responses: list[dict | None]):
        self.responses = list(responses)
        self.prompts: list[str] = []

    def complete_json(self, system: str, user: str) -> dict | None:
        self.prompts.append(user)
        return self.responses.pop(0) if self.responses else None

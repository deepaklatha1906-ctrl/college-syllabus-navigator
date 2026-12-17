"""PDF extraction.

Two complementary extractors, both preserving the source layout:

- PyMuPDF text spans: reading-order lines with font information, so the parser
  can tell bold headings from body text.
- pdfplumber tables: the curriculum tables (semester course lists) are real
  ruled tables and extract cleanly as rows/cells.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

import pdfplumber
import pymupdf

PAGE_HEADER_RE = re.compile(r"^Page\s+\d+\s+of\s+\d+$")


def normalize_text(text: str) -> str:
    """Collapse arbitrary whitespace (PDF extraction inserts line breaks mid-sentence)."""
    return " ".join(text.split())


@dataclass(frozen=True)
class Span:
    text: str
    bold: bool
    size: float
    font: str


@dataclass(frozen=True)
class Line:
    """One physical line of text on a page, with its spans."""

    page: int  # 1-based
    index: int  # 0-based position in the document
    spans: tuple[Span, ...]

    @property
    def text(self) -> str:
        return normalize_text("".join(span.text for span in self.spans))

    @property
    def is_bold(self) -> bool:
        """True when the first visible span is bold (headings start bold)."""
        for span in self.spans:
            if span.text.strip():
                return span.bold
        return False

    @property
    def heading_text(self) -> str:
        """The leading bold run of the line, e.g. 'Suggested Activities:'.

        Bold runs can be split over several spans ('Suggested' + 'Activities:'),
        so we concatenate consecutive bold spans until the first regular one.
        """
        parts: list[str] = []
        for span in self.spans:
            if not span.text.strip():
                continue
            if not span.bold:
                break
            parts.append(span.text)
        return normalize_text("".join(parts))


@dataclass
class ExtractedDocument:
    path: Path
    page_count: int
    lines: list[Line] = field(default_factory=list)
    tables: list[tuple[int, list[list[str | None]]]] = field(default_factory=list)


def _span_from_raw(raw: dict) -> Span:
    font = raw.get("font", "")
    flags = raw.get("flags", 0)
    return Span(
        text=raw.get("text", ""),
        bold="Bold" in font or bool(flags & 16),
        size=float(raw.get("size", 0.0)),
        font=font,
    )


def extract_lines(path: Path) -> tuple[int, list[Line]]:
    """Extract reading-order lines with span metadata, dropping page headers."""
    doc = pymupdf.open(path)
    lines: list[Line] = []
    try:
        page_count = len(doc)
        for page_index, page in enumerate(doc):
            data = page.get_text("dict")
            for block in data.get("blocks", []):
                for raw_line in block.get("lines", []):
                    spans = tuple(
                        span
                        for raw in raw_line.get("spans", [])
                        if (span := _span_from_raw(raw)).text.strip()
                    )
                    if not spans:
                        continue
                    joined = normalize_text("".join(s.text for s in spans))
                    if not joined or PAGE_HEADER_RE.match(joined):
                        continue
                    lines.append(Line(page=page_index + 1, index=len(lines), spans=spans))
    finally:
        doc.close()
    return page_count, lines


def extract_tables(path: Path) -> list[tuple[int, list[list[str | None]]]]:
    """Extract ruled tables page by page with pdfplumber."""
    tables: list[tuple[int, list[list[str | None]]]] = []
    with pdfplumber.open(path) as pdf:
        for page_index, page in enumerate(pdf.pages):
            for table in page.extract_tables():
                if table:
                    tables.append((page_index + 1, table))
    return tables


def extract_document(path: Path) -> ExtractedDocument:
    page_count, lines = extract_lines(path)
    tables = extract_tables(path)
    return ExtractedDocument(path=path, page_count=page_count, lines=lines, tables=tables)

"""Command line entry point.

    python -m app.cli --pdf "..\\data\\B.Tech. AI and DS.pdf" --out out/normalized.json
    python -m app.cli --pdf ... --out ... --llm   # enable the OpenRouter fallback
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from app.config import get_settings
from app.parser.llm_fallback import OpenRouterClient
from app.pipeline import run_pipeline


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Parse a syllabus PDF into normalized JSON.")
    parser.add_argument("--pdf", required=True, type=Path, help="Path to the syllabus PDF")
    parser.add_argument("--out", type=Path, default=None, help="Output JSON file (default: stdout)")
    parser.add_argument(
        "--llm",
        action="store_true",
        help="Enable the OpenRouter free-model fallback for ambiguous sections",
    )
    args = parser.parse_args(argv)

    if not args.pdf.is_file():
        print(f"error: PDF not found: {args.pdf}", file=sys.stderr)
        return 1

    client = OpenRouterClient(get_settings()) if args.llm else None
    syllabus = run_pipeline(args.pdf, client)
    payload = syllabus.model_dump_json(indent=2)

    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(payload, encoding="utf-8")
        errors = sum(1 for issue in syllabus.issues if issue.severity == "error")
        warnings = sum(1 for issue in syllabus.issues if issue.severity == "warning")
        print(
            f"Wrote {args.out} - {len(syllabus.courses)} detailed courses, "
            f"{len(syllabus.semesters)} semesters, {errors} errors, {warnings} warnings."
        )
    else:
        print(payload)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

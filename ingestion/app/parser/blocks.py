"""Split a course section into heading blocks.

In this PDF every field label and every topic heading is bold:
"Course Objectives:", "Differential Calculus:", "Activities:", "Weightage:",
"References:", "Description of CO", ...

A block starts at a bold line and owns the rest of that line plus all following
regular lines, until the next bold line.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from app.pdf.extract import Line


@dataclass
class Block:
    heading: str
    content: list[str] = field(default_factory=list)

    @property
    def heading_lower(self) -> str:
        return self.heading.lower().rstrip(":").strip()

    @property
    def text(self) -> str:
        return " ".join(self.content).strip()


def split_blocks(lines: list[Line]) -> list[Block]:
    blocks: list[Block] = []
    for line in lines:
        if line.is_bold:
            heading = line.heading_text
            block = Block(heading=heading)
            rest = line.text[len(heading) :].strip() if line.text.startswith(heading) else ""
            if rest:
                block.content.append(rest)
            blocks.append(block)
        elif blocks and line.text:
            blocks[-1].content.append(line.text)
    return blocks

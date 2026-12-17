"""LLM fallback for ambiguous sections.

Deterministic rules run first. Only when a section is clearly present but could
not be parsed (e.g. a "Weightage:" heading with no readable percentages, or a
detailed course page with no detectable topic sections) do we ask a free
OpenRouter model for a strict-JSON repair. Every response is validated with
Pydantic before use; on any failure we keep the deterministic result and flag
an issue for the admin.
"""

from __future__ import annotations

import json
import logging
import re
from typing import Protocol

import httpx
from pydantic import BaseModel, ValidationError

from app.config import Settings
from app.models.schema import MarkComponentOut, UnitOut

logger = logging.getLogger(__name__)

MAX_INPUT_CHARS = 12000


class LLMClient(Protocol):
    """Minimal client interface; faked in tests."""

    def complete_json(self, system: str, user: str) -> dict | None: ...


class OpenRouterClient:
    """OpenRouter chat-completions client. Free models only, name from config."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def complete_json(self, system: str, user: str) -> dict | None:
        if not self.settings.openrouter_api_key or not self.settings.openrouter_model:
            return None
        headers = {
            "Authorization": f"Bearer {self.settings.openrouter_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.settings.openrouter_model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "temperature": 0,
        }
        with httpx.Client(timeout=60) as client:
            response = client.post(
                f"{self.settings.openrouter_base_url}/chat/completions",
                headers=headers,
                json=payload,
            )
            response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
        return _extract_json_object(content)


def _extract_json_object(content: str) -> dict | None:
    """Models sometimes wrap JSON in prose or code fences; take the first object."""
    match = re.search(r"\{.*\}", content, re.DOTALL)
    if not match:
        return None
    try:
        data = json.loads(match.group())
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None


class _UnitItem(BaseModel):
    title: str
    content: str | None = None


class _UnitsPayload(BaseModel):
    units: list[_UnitItem]


class _MarkItem(BaseModel):
    name: str
    weightage: float | None = None


class _MarksPayload(BaseModel):
    components: list[_MarkItem]


SYSTEM_PROMPT = (
    "You repair structured data extracted from a college syllabus PDF. "
    "Reply with a single JSON object only - no prose, no markdown fences. "
    "Never invent content that is not in the provided text."
)


class LLMFallback:
    """Budgeted fallback executor (at most `max_calls` model calls per document)."""

    def __init__(self, client: LLMClient | None, max_calls: int = 20) -> None:
        self.client = client
        self.max_calls = max_calls
        self.calls = 0

    @property
    def enabled(self) -> bool:
        return self.client is not None and self.calls < self.max_calls

    def _ask(self, prompt: str) -> dict | None:
        if not self.enabled or self.client is None:
            return None
        self.calls += 1
        try:
            return self.client.complete_json(SYSTEM_PROMPT, prompt)
        except Exception as error:  # noqa: BLE001 - network/model errors must never crash ingestion
            logger.warning("LLM fallback call failed: %s", error)
            return None

    def repair_units(self, course_code: str | None, raw_text: str) -> list[UnitOut] | None:
        prompt = (
            "The following course page contains topic sections that could not be segmented. "
            "Split it into topic sections. For each section give a short title and its content. "
            'Return JSON shaped exactly like {"units": [{"title": "...", "content": "..."}]}.\n\n'
            f"Course: {course_code or 'unknown'}\n"
            f"Text:\n{raw_text[:MAX_INPUT_CHARS]}"
        )
        data = self._ask(prompt)
        if not data:
            return None
        try:
            payload = _UnitsPayload.model_validate(data)
        except ValidationError:
            return None
        return [
            UnitOut(ordinal=i + 1, title=item.title.strip(), content=item.content)
            for i, item in enumerate(payload.units)
            if item.title.strip()
        ] or None

    def repair_marks(self, course_code: str | None, raw_text: str) -> list[MarkComponentOut] | None:
        prompt = (
            "The following text describes how marks are split for a course. Extract the components. "
            'Return JSON shaped exactly like {"components": [{"name": "...", "weightage": 40}]}. '
            "Use weightage only when a percentage is stated.\n\n"
            f"Course: {course_code or 'unknown'}\n"
            f"Text:\n{raw_text[:MAX_INPUT_CHARS]}"
        )
        data = self._ask(prompt)
        if not data:
            return None
        try:
            payload = _MarksPayload.model_validate(data)
        except ValidationError:
            return None
        return [MarkComponentOut(name=item.name, weightage=item.weightage) for item in payload.components] or None

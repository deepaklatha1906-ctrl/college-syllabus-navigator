"""Chat models via OpenRouter (free models only), with a second-model fallback.

The model names are configuration, never code. When the primary free model
fails (rate limit, outage, bad response) the fallback model is tried; if both
fail the caller gets a ChatUnavailable with a message that is safe to show.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol

import httpx

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)

Message = dict[str, str]


@lru_cache
def _shared_http_client() -> httpx.Client:
    """One connection pool per process - reused across chat calls."""
    return httpx.Client(timeout=60)


class ChatUnavailable(RuntimeError):
    """No model could answer - the message is safe to show to the user."""


@dataclass
class ChatResult:
    content: str
    model: str
    fallback_used: bool = False


class ChatModel(Protocol):
    def chat(
        self, messages: list[Message], temperature: float = 0.2, max_tokens: int = 1200
    ) -> ChatResult: ...


class OpenRouterChat:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None) -> None:
        self.settings = settings
        self._transport = transport

    def _call_model(
        self, model: str, messages: list[Message], temperature: float, max_tokens: int
    ) -> str:
        headers = {
            "Authorization": f"Bearer {self.settings.openrouter_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        # Reuse the shared connection pool in production; tests inject a transport.
        client = (
            httpx.Client(timeout=60, transport=self._transport)
            if self._transport is not None
            else _shared_http_client()
        )
        response = client.post(
            f"{self.settings.openrouter_base_url}/chat/completions",
            headers=headers,
            json=payload,
        )
        response.raise_for_status()
        choices = response.json().get("choices") or []
        content = (choices[0].get("message") or {}).get("content") if choices else ""
        if not content or not content.strip():
            raise ValueError("empty response")
        return content.strip()

    def chat(
        self, messages: list[Message], temperature: float = 0.2, max_tokens: int = 1200
    ) -> ChatResult:
        if not self.settings.openrouter_api_key:
            raise ChatUnavailable("The AI assistant is not configured yet.")
        models = [
            model
            for model in (self.settings.openrouter_model, self.settings.openrouter_fallback_model)
            if model
        ]
        if not models:
            raise ChatUnavailable("The AI assistant is not configured yet.")

        for index, model in enumerate(dict.fromkeys(models)):
            try:
                content = self._call_model(model, messages, temperature, max_tokens)
                return ChatResult(content=content, model=model, fallback_used=index > 0)
            except Exception as error:  # noqa: BLE001 - never leak provider errors to students
                logger.warning("Model %s failed: %s", model, error)

        raise ChatUnavailable(
            "The AI assistant is temporarily unavailable. Please try again in a minute."
        )


@lru_cache
def get_chat_model() -> ChatModel:
    return OpenRouterChat(get_settings())

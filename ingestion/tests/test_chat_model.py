"""Unit tests for the OpenRouter chat client (primary -> fallback)."""

import json

import httpx
import pytest

from app.ai.llm import ChatUnavailable, OpenRouterChat
from app.config import Settings


def make_settings(**overrides) -> Settings:
    defaults = {
        "openrouter_api_key": "test-key",
        "openrouter_model": "vendor/model-a:free",
        "openrouter_fallback_model": "vendor/model-b:free",
    }
    defaults.update(overrides)
    return Settings(**defaults)


MESSAGES = [{"role": "user", "content": "Explain stacks"}]


def test_falls_back_to_second_model():
    called: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content)
        called.append(payload["model"])
        if payload["model"] == "vendor/model-a:free":
            return httpx.Response(429, json={"error": {"message": "rate limited"}})
        return httpx.Response(200, json={"choices": [{"message": {"content": "Fallback answer"}}]})

    client = OpenRouterChat(make_settings(), transport=httpx.MockTransport(handler))
    result = client.chat(MESSAGES)
    assert result.content == "Fallback answer"
    assert result.model == "vendor/model-b:free"
    assert result.fallback_used is True
    assert called == ["vendor/model-a:free", "vendor/model-b:free"]


def test_primary_success_does_not_call_fallback():
    called: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        called.append(json.loads(request.content)["model"])
        return httpx.Response(200, json={"choices": [{"message": {"content": "Primary answer"}}]})

    client = OpenRouterChat(make_settings(), transport=httpx.MockTransport(handler))
    result = client.chat(MESSAGES)
    assert result.fallback_used is False
    assert called == ["vendor/model-a:free"]


def test_all_models_failing_raises_friendly_error():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, json={"error": "boom"})

    client = OpenRouterChat(make_settings(), transport=httpx.MockTransport(handler))
    with pytest.raises(ChatUnavailable) as error:
        client.chat(MESSAGES)
    assert "temporarily unavailable" in str(error.value)


def test_empty_response_is_rejected():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"choices": [{"message": {"content": "   "}}]})

    client = OpenRouterChat(make_settings(), transport=httpx.MockTransport(handler))
    with pytest.raises(ChatUnavailable):
        client.chat(MESSAGES)


def test_missing_api_key_is_unavailable():
    client = OpenRouterChat(make_settings(openrouter_api_key=""))
    with pytest.raises(ChatUnavailable):
        client.chat(MESSAGES)

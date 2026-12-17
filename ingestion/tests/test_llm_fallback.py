"""Unit tests for the budgeted LLM fallback (no network - the client is faked)."""

from app.parser.llm_fallback import LLMFallback
from tests.conftest import FakeLLMClient


def test_repair_units_validates_payload():
    client = FakeLLMClient([{"units": [{"title": "Intro", "content": "Basics"}, {"title": "Advanced"}]}])
    fallback = LLMFallback(client)
    units = fallback.repair_units("MA25C01", "some raw text")
    assert units is not None
    assert [(u.ordinal, u.title, u.content) for u in units] == [
        (1, "Intro", "Basics"),
        (2, "Advanced", None),
    ]
    assert fallback.calls == 1
    assert "MA25C01" in client.prompts[0]


def test_repair_units_rejects_invalid_payload():
    client = FakeLLMClient([{"units": [{"wrong": "shape"}]}])
    fallback = LLMFallback(client)
    assert fallback.repair_units("MA25C01", "text") is None


def test_repair_marks():
    client = FakeLLMClient([{"components": [{"name": "Continuous Assessment", "weightage": 40}]}])
    fallback = LLMFallback(client)
    components = fallback.repair_marks("MA25C01", "Weightage: ...")
    assert components is not None
    assert components[0].name == "Continuous Assessment"
    assert components[0].weightage == 40


def test_budget_is_enforced():
    client = FakeLLMClient([{"units": [{"title": "One"}]}, {"units": [{"title": "Two"}]}])
    fallback = LLMFallback(client, max_calls=1)
    assert fallback.repair_units("X", "text") is not None
    assert fallback.repair_units("X", "text") is None
    assert fallback.calls == 1


def test_client_errors_are_swallowed():
    class Exploding:
        def complete_json(self, system: str, user: str) -> dict | None:
            raise RuntimeError("network down")

    fallback = LLMFallback(Exploding())
    assert fallback.repair_units("X", "text") is None


def test_no_client_means_disabled():
    fallback = LLMFallback(None)
    assert not fallback.enabled
    assert fallback.repair_units("X", "text") is None

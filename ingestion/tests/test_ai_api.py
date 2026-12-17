"""API tests for the /embed and /chat endpoints (models faked)."""

import pytest
from fastapi.testclient import TestClient

from app import main
from app.ai.embeddings import HashedEmbedder
from app.ai.llm import ChatResult, ChatUnavailable

client = TestClient(main.app)


@pytest.fixture
def hashed_embedder(monkeypatch):
    monkeypatch.setattr(main, "get_embedder", lambda: HashedEmbedder())


def test_embed_returns_vectors(hashed_embedder):
    response = client.post("/embed", json={"texts": ["hello world", "second text"]})
    assert response.status_code == 200
    body = response.json()
    assert body["dimension"] == 384
    assert body["model"] == "hashed-dev-384"
    assert len(body["embeddings"]) == 2
    assert all(len(vector) == 384 for vector in body["embeddings"])


def test_embed_rejects_empty_list():
    response = client.post("/embed", json={"texts": []})
    assert response.status_code == 422


def test_embed_rejects_long_text(hashed_embedder):
    response = client.post("/embed", json={"texts": ["x" * 8001]})
    assert response.status_code == 413


def test_chat_returns_model_answer(monkeypatch):
    class FakeChat:
        def chat(self, messages, temperature=0.2, max_tokens=1200):
            assert messages[0]["content"] == "Summarize unit 1"
            return ChatResult(content="Short summary", model="fake-model", fallback_used=False)

    monkeypatch.setattr(main, "get_chat_model", lambda: FakeChat())
    response = client.post("/chat", json={"messages": [{"role": "user", "content": "Summarize unit 1"}]})
    assert response.status_code == 200
    assert response.json() == {"content": "Short summary", "model": "fake-model", "fallbackUsed": False}


def test_chat_unavailable_maps_to_503(monkeypatch):
    class FailingChat:
        def chat(self, *args, **kwargs):
            raise ChatUnavailable("The AI assistant is temporarily unavailable.")

    monkeypatch.setattr(main, "get_chat_model", lambda: FailingChat())
    response = client.post("/chat", json={"messages": [{"role": "user", "content": "hi"}]})
    assert response.status_code == 503
    assert "temporarily unavailable" in response.json()["detail"]


def test_service_token_is_enforced(monkeypatch, hashed_embedder):
    monkeypatch.setattr(main.settings, "service_token", "secret-token")
    assert client.post("/embed", json={"texts": ["hi"]}).status_code == 401
    ok = client.post(
        "/embed",
        json={"texts": ["hi"]},
        headers={"X-Service-Token": "secret-token"},
    )
    assert ok.status_code == 200

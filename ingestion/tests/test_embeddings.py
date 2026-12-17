"""Unit tests for the embedding providers."""

import math

from app.ai.embeddings import HashedEmbedder


def test_dimension_matches_schema_and_is_normalized():
    embedder = HashedEmbedder()
    [vector] = embedder.embed(["data structures and algorithms"])
    assert len(vector) == 384
    assert math.isclose(sum(value * value for value in vector), 1.0, rel_tol=1e-9)


def test_deterministic_and_discriminative():
    embedder = HashedEmbedder()
    first, second = embedder.embed(["stack and queue", "binary tree"])
    again_first, again_second = embedder.embed(["stack and queue", "binary tree"])
    assert first == again_first
    assert second == again_second
    assert first != second


def test_empty_text_returns_zero_vector():
    [vector] = HashedEmbedder().embed([""])
    assert vector == [0.0] * 384

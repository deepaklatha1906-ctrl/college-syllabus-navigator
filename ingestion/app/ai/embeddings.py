"""Embedding providers.

Production uses a local sentence-transformers model (zero cost). When it is not
installed (CI, this constrained dev machine) a deterministic hashed embedder is
used so the whole RAG pipeline can still run and be tested. The provider name is
stored with every chunk so vectors from different embedders are never mixed.
"""

from __future__ import annotations

import hashlib
import logging
import math
from functools import lru_cache
from typing import Protocol

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)


class Embedder(Protocol):
    name: str
    dimension: int

    def embed(self, texts: list[str]) -> list[list[float]]: ...


class HashedEmbedder:
    """Deterministic bag-of-words embedding - development/tests only."""

    name = "hashed-dev-384"
    dimension = 384

    def embed(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for text in texts:
            vector = [0.0] * self.dimension
            for token in text.lower().split():
                digest = hashlib.sha256(token.encode("utf-8")).digest()
                index = int.from_bytes(digest[:4], "big") % self.dimension
                sign = 1.0 if digest[4] % 2 == 0 else -1.0
                vector[index] += sign
            norm = math.sqrt(sum(value * value for value in vector)) or 1.0
            vectors.append([value / norm for value in vector])
        return vectors


class SentenceTransformerEmbedder:
    """Local all-MiniLM style embeddings (normalized, 384 dimensions)."""

    def __init__(self, model_name: str) -> None:
        from sentence_transformers import SentenceTransformer  # optional heavy dependency

        self._model = SentenceTransformer(model_name)
        self.name = model_name
        self.dimension = int(self._model.get_sentence_embedding_dimension())

    def embed(self, texts: list[str]) -> list[list[float]]:
        vectors = self._model.encode(texts, normalize_embeddings=True)
        return [vector.tolist() for vector in vectors]


def build_embedder(settings: Settings) -> Embedder:
    provider = settings.embedding_provider.lower()
    if provider == "hashed":
        return HashedEmbedder()
    if provider in ("auto", "sentence-transformers"):
        try:
            return SentenceTransformerEmbedder(settings.embedding_model)
        except ImportError:
            if provider == "sentence-transformers":
                raise
            logger.warning(
                "sentence-transformers is not installed - using the deterministic "
                "development embedder. Do not use it in production."
            )
            return HashedEmbedder()
    raise ValueError(f"Unknown EMBEDDING_PROVIDER: {settings.embedding_provider}")


@lru_cache
def get_embedder() -> Embedder:
    settings = get_settings()
    embedder = build_embedder(settings)
    if embedder.dimension != settings.embedding_dimension:
        raise RuntimeError(
            f"Embedding dimension {embedder.dimension} does not match the database "
            f"column dimension {settings.embedding_dimension}."
        )
    return embedder

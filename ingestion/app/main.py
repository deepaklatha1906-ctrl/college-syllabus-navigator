"""Syllabus Navigator ingestion service.

Responsibilities (built up over phases):
- Phase 2: extract and parse the syllabus PDF into normalized JSON.
- Phase 6: embeddings and chat for the AI study assistant.
"""

from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.ai.embeddings import get_embedder
from app.ai.llm import ChatUnavailable, get_chat_model
from app.config import get_settings
from app.parser.llm_fallback import OpenRouterClient
from app.pipeline import run_pipeline

settings = get_settings()

app = FastAPI(
    title="Syllabus Navigator Ingestion Service",
    version="0.1.0",
    description="PDF ingestion, validation and AI helpers for the College Syllabus Navigator.",
)

MAX_UPLOAD_BYTES = 30 * 1024 * 1024
PDF_SIGNATURE = b"%PDF-"


def _check_service_token(token: str | None) -> None:
    """Only the Next.js backend (which holds the token) may call the service."""
    if settings.service_token and token != settings.service_token:
        raise HTTPException(status_code=401, detail="Invalid service token")


def _select_client(llm: bool) -> OpenRouterClient | None:
    return OpenRouterClient(settings) if llm else None


@app.get("/health")
def health() -> dict[str, str]:
    """Liveness probe used by the Next.js backend and deployment platforms."""
    return {"status": "ok", "environment": settings.environment}


@app.post("/ingest")
async def ingest(
    file: UploadFile = File(...),  # noqa: B008 - FastAPI dependency idiom
    llm: bool = False,
    x_service_token: str | None = Header(default=None),
) -> dict:
    """Parse an uploaded syllabus PDF and return the normalized JSON + issues."""
    _check_service_token(x_service_token)

    if file.content_type not in {"application/pdf", "application/octet-stream"}:
        raise HTTPException(status_code=415, detail="Expected a PDF upload")

    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="PDF exceeds the 30 MB limit")
    if not data.startswith(PDF_SIGNATURE):
        raise HTTPException(status_code=400, detail="File is not a PDF")

    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
        tmp.write(data)
        tmp_path = Path(tmp.name)

    try:
        syllabus = await run_in_threadpool(run_pipeline, tmp_path, _select_client(llm))
    finally:
        tmp_path.unlink(missing_ok=True)

    return syllabus.model_dump(mode="json")


# ---------------------------------------------------------------------------
# AI helpers (Phase 6)
# ---------------------------------------------------------------------------

MAX_EMBED_TEXTS = 64
MAX_EMBED_CHARS = 8000


class EmbedRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=MAX_EMBED_TEXTS)


class EmbedResponse(BaseModel):
    model: str
    dimension: int
    embeddings: list[list[float]]


@app.post("/embed", response_model=EmbedResponse)
def embed(
    request: EmbedRequest,
    x_service_token: str | None = Header(default=None),
) -> EmbedResponse:
    """Embed texts with the local zero-cost model."""
    _check_service_token(x_service_token)
    if any(len(text) > MAX_EMBED_CHARS for text in request.texts):
        raise HTTPException(status_code=413, detail=f"Each text must be at most {MAX_EMBED_CHARS} characters")
    embedder = get_embedder()
    vectors = embedder.embed(request.texts)
    return EmbedResponse(model=embedder.name, dimension=embedder.dimension, embeddings=vectors)


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(min_length=1, max_length=20000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=20)
    temperature: float = Field(default=0.2, ge=0, le=1)
    max_tokens: int = Field(default=1200, ge=64, le=4000)


class ChatResponse(BaseModel):
    content: str
    model: str
    fallbackUsed: bool


@app.post("/chat", response_model=ChatResponse)
def chat(
    request: ChatRequest,
    x_service_token: str | None = Header(default=None),
) -> ChatResponse:
    """Chat completion through OpenRouter free models (with fallback)."""
    _check_service_token(x_service_token)
    try:
        result = get_chat_model().chat(
            [message.model_dump() for message in request.messages],
            temperature=request.temperature,
            max_tokens=request.max_tokens,
        )
    except ChatUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return ChatResponse(content=result.content, model=result.model, fallbackUsed=result.fallback_used)

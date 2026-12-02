"""Replaceable AI provider abstraction for Gemini API and optional local Ollama."""

from abc import ABC, abstractmethod
import asyncio
from dataclasses import dataclass
import json
import re
from typing import Any, Dict, Optional

import httpx

from app.core.config import Settings, get_settings


class ProviderUnavailableError(RuntimeError):
    """Raised when no configured AI provider can be reached."""


@dataclass
class ProviderStatus:
    active_provider: str
    model: str
    configured: bool
    fallback_available: bool
    note: str


class AIProvider(ABC):
    """Abstract base class so Gemini, Ollama, or deterministic fallbacks are interchangeable."""

    @property
    @abstractmethod
    def name(self) -> str:
        ...

    @abstractmethod
    def status(self) -> ProviderStatus:
        ...

    @abstractmethod
    async def generate_text(self, prompt: str, system_prompt: Optional[str] = None) -> str:
        ...

    async def generate_json(
        self, prompt: str, system_prompt: Optional[str] = None
    ) -> Dict[str, Any]:
        raw = await self.generate_text(
            prompt=prompt,
            system_prompt=(
                (system_prompt or "")
                + "\nRespond with valid JSON only. Do not wrap in markdown prose."
            ).strip(),
        )
        return _extract_json_object(raw)


def _extract_json_object(raw: str) -> Dict[str, Any]:
    cleaned = raw.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        brace_start = cleaned.find("{")
        brace_end = cleaned.rfind("}")
        if brace_start != -1 and brace_end > brace_start:
            cleaned = cleaned[brace_start : brace_end + 1]
    return json.loads(cleaned)


class GeminiProvider(AIProvider):
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    @property
    def name(self) -> str:
        return "gemini"

    def status(self) -> ProviderStatus:
        has_key = bool(self._settings.gemini_api_key.strip())
        return ProviderStatus(
            active_provider="gemini",
            model=self._settings.gemini_model,
            configured=has_key,
            fallback_available=True,
            note=(
                f"Gemini API ready ({self._settings.gemini_model})."
                if has_key
                else "GEMINI_API_KEY not set in .env; deterministic coaching fallback active until key is added."
            ),
        )

    def _call_sync(self, prompt: str, system_prompt: Optional[str]) -> str:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=self._settings.gemini_api_key.strip())
        config = (
            types.GenerateContentConfig(system_instruction=system_prompt)
            if system_prompt
            else None
        )
        candidate_models = []
        for m in [
            self._settings.gemini_model,
            "gemini-3.8-flash",
            "gemini-3.7-flash",
            "gemini-3.5-flash-lite",
        ]:
            if m and m not in candidate_models:
                candidate_models.append(m)

        last_exc: Optional[Exception] = None
        for model_name in candidate_models:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=config,
                )
                return (response.text or "").strip()
            except Exception as exc:
                last_exc = exc
                msg = str(exc)
                if (
                    "503" in msg
                    or "UNAVAILABLE" in msg
                    or "429" in msg
                    or "404" in msg
                    or "NOT_FOUND" in msg
                ):
                    continue
                raise
        if last_exc is not None:
            raise last_exc
        return ""

    async def generate_text(self, prompt: str, system_prompt: Optional[str] = None) -> str:
        if not self._settings.gemini_api_key.strip():
            raise ProviderUnavailableError("GEMINI_API_KEY is not configured.")
        try:
            return await asyncio.wait_for(
                asyncio.to_thread(self._call_sync, prompt, system_prompt),
                timeout=28.0,
            )
        except asyncio.TimeoutError as exc:
            raise ProviderUnavailableError("Gemini request timed out after 28s.") from exc
        except Exception as exc:
            raise ProviderUnavailableError(f"Gemini request failed: {exc}") from exc

    def _transcribe_sync(self, audio_bytes: bytes, mime_type: str) -> str:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=self._settings.gemini_api_key.strip())
        part = types.Part.from_bytes(data=audio_bytes, mime_type=mime_type)
        prompt = (
            "Transcribe this English speech recording verbatim, preserving natural filler words "
            "(such as um, uh, like) and pauses if audible. Return ONLY the plain transcript text."
        )
        candidate_models = []
        for m in [self._settings.gemini_model, "gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.5-flash-lite"]:
            if m and m not in candidate_models:
                candidate_models.append(m)

        last_exc: Optional[Exception] = None
        for model_name in candidate_models:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=[prompt, part],
                )
                return (response.text or "").strip()
            except Exception as exc:
                last_exc = exc
                msg = str(exc)
                if "503" in msg or "UNAVAILABLE" in msg or "429" in msg or "404" in msg or "NOT_FOUND" in msg:
                    continue
                raise
        if last_exc is not None:
            raise last_exc
        return ""

    async def transcribe_audio(self, audio_bytes: bytes, mime_type: str = "audio/webm") -> str:
        if not self._settings.gemini_api_key.strip():
            raise ProviderUnavailableError("GEMINI_API_KEY is required for server-side audio transcription.")
        try:
            return await asyncio.wait_for(
                asyncio.to_thread(self._transcribe_sync, audio_bytes, mime_type),
                timeout=30.0,
            )
        except asyncio.TimeoutError as exc:
            raise ProviderUnavailableError("Audio transcription timed out after 30s.") from exc
        except Exception as exc:
            raise ProviderUnavailableError(f"Audio transcription failed: {exc}") from exc


class OllamaProvider(AIProvider):
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    @property
    def name(self) -> str:
        return "ollama"

    def status(self) -> ProviderStatus:
        return ProviderStatus(
            active_provider="ollama",
            model=self._settings.ollama_model,
            configured=bool(self._settings.ollama_base_url.strip()),
            fallback_available=False,
            note=f"Local Ollama target: {self._settings.ollama_base_url} ({self._settings.ollama_model})",
        )

    async def generate_text(self, prompt: str, system_prompt: Optional[str] = None) -> str:
        base_url = self._settings.ollama_base_url.rstrip("/")
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                resp = await client.post(
                    f"{base_url}/api/chat",
                    json={
                        "model": self._settings.ollama_model,
                        "messages": messages,
                        "stream": False,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                return (data.get("message", {}).get("content") or "").strip()
        except Exception as exc:
            raise ProviderUnavailableError(f"Ollama request failed: {exc}") from exc


class GroqProvider(AIProvider):
    """Free OpenAI-compatible Groq cloud fallback (works globally, including EU regions)."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    @property
    def name(self) -> str:
        return "groq"

    def status(self) -> ProviderStatus:
        has_key = bool(self._settings.groq_api_key.strip())
        return ProviderStatus(
            active_provider="groq",
            model=self._settings.groq_model,
            configured=has_key,
            fallback_available=False,
            note=(
                f"Groq API ready ({self._settings.groq_model})."
                if has_key
                else "GROQ_API_KEY not set."
            ),
        )

    async def generate_text(self, prompt: str, system_prompt: Optional[str] = None) -> str:
        key = self._settings.groq_api_key.strip()
        if not key:
            raise ProviderUnavailableError("GROQ_API_KEY is not configured.")
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {key}"},
                    json={
                        "model": self._settings.groq_model,
                        "messages": messages,
                        "temperature": 0.4,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                return (
                    data.get("choices", [{}])[0]
                    .get("message", {})
                    .get("content", "")
                    .strip()
                )
        except Exception as exc:
            raise ProviderUnavailableError(f"Groq request failed: {exc}") from exc


class AutoAIProvider(AIProvider):
    """Tries Gemini first when configured, then Groq (if keyed), then local Ollama."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._gemini = GeminiProvider(settings)
        self._groq = GroqProvider(settings)
        self._ollama = OllamaProvider(settings)

    @property
    def name(self) -> str:
        return "auto"

    def status(self) -> ProviderStatus:
        gem = self._gemini.status()
        groq = self._groq.status()
        return ProviderStatus(
            active_provider="auto",
            model=gem.model if gem.configured else (groq.model if groq.configured else self._settings.ollama_model),
            configured=gem.configured or groq.configured,
            fallback_available=True,
            note="Auto mode: Gemini primary with Groq/Ollama fallback.",
        )

    async def generate_text(self, prompt: str, system_prompt: Optional[str] = None) -> str:
        if self._settings.gemini_api_key.strip():
            try:
                return await self._gemini.generate_text(prompt, system_prompt)
            except ProviderUnavailableError:
                pass
        if self._settings.groq_api_key.strip():
            try:
                return await self._groq.generate_text(prompt, system_prompt)
            except ProviderUnavailableError:
                pass
        return await self._ollama.generate_text(prompt, system_prompt)


def get_ai_provider(
    settings: Optional[Settings] = None,
    preferred: Optional[str] = None,
) -> AIProvider:
    cfg = settings or get_settings()
    choice = (preferred or cfg.ai_provider).lower()
    if choice == "ollama":
        return OllamaProvider(cfg)
    if choice == "groq":
        return GroqProvider(cfg)
    if choice == "auto":
        return AutoAIProvider(cfg)
    # If Gemini is selected and Groq key is also present, allow transparent fallback on geo/quota errors
    if choice == "gemini" and cfg.groq_api_key.strip():
        return AutoAIProvider(cfg)
    return GeminiProvider(cfg)

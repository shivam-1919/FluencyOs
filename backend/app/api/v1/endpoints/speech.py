from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.api.deps import get_current_user
from app.models.user import User
from app.services.ai_provider import GeminiProvider, ProviderUnavailableError
from app.core.config import get_settings

router = APIRouter()

MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB cap per clip


@router.post("/transcribe")
async def transcribe_audio_clip(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Server-side audio transcription for mobile/browser clients lacking Web Speech API."""
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio recording.")
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio clip exceeds 10 MB limit.")

    mime_type = (file.content_type or "audio/webm").split(";")[0].strip()
    provider = GeminiProvider(get_settings())
    try:
        transcript = await provider.transcribe_audio(audio_bytes=audio_bytes, mime_type=mime_type)
    except ProviderUnavailableError as exc:
        msg = str(exc)
        if "location is not supported" in msg.lower():
            msg = (
                "Server region is geo-blocked by Google Gemini API ('User location is not supported'). "
                "Deploy backend in US (e.g. Render Oregon or Hugging Face US Space)."
            )
        raise HTTPException(status_code=503, detail=msg) from exc

    return {
        "user_id": current_user.id,
        "transcript": transcript,
        "provider": "gemini-audio",
        "mime_type": mime_type,
    }

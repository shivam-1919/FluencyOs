import asyncio
import base64
import json
import time
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from google import genai
from google.genai import types
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.security import decode_access_token
from app.db.session import SessionLocal, get_db
from app.models.learning import InterviewSession
from app.models.user import User
from app.schemas.phase4_5_6 import (
    InterviewAnswerRequest,
    InterviewAnswerResponse,
    InterviewSessionDetail,
    InterviewStartRequest,
    InterviewStartResponse,
)
from app.services.phase4_5_6_service import phase456_service

router = APIRouter()

ALLOWED_LIVE_VOICES = {"Aoede", "Kore", "Charon", "Fenrir", "Puck"}


@router.post("/start", response_model=InterviewStartResponse, status_code=201)
async def start_interview(
    payload: InterviewStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InterviewStartResponse:
    return await phase456_service.start_interview(
        db=db, user=current_user, payload=payload
    )


@router.post("/{session_id}/answer", response_model=InterviewAnswerResponse)
async def submit_answer(
    session_id: str,
    payload: InterviewAnswerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InterviewAnswerResponse:
    try:
        return await phase456_service.submit_interview_answer(
            db=db, user=current_user, session_id=session_id, payload=payload
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{session_id}/finish", response_model=InterviewSessionDetail)
def finish_interview(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InterviewSessionDetail:
    try:
        return phase456_service.finish_interview(
            db=db, user=current_user, session_id=session_id
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/history", response_model=List[InterviewSessionDetail])
def get_interview_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[InterviewSessionDetail]:
    return phase456_service.list_interviews(db=db, user=current_user)


@router.get("/{session_id}", response_model=InterviewSessionDetail)
def get_interview_detail(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InterviewSessionDetail:
    try:
        return phase456_service.get_interview_detail(
            db=db, user=current_user, session_id=session_id
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.websocket("/live-ws")
async def live_interview_ws(
    websocket: WebSocket,
    session_id: str = Query(...),
    token: str = Query(...),
    voice: str = Query(default="Aoede"),
) -> None:
    """Real-time bidirectional voice + webcam video interview bridge using Gemini Live."""
    await websocket.accept()
    settings = get_settings()
    if not settings.gemini_api_key.strip():
        await websocket.send_json({"type": "error", "message": "GEMINI_API_KEY is not configured on backend."})
        await websocket.close(code=4003)
        return

    db = SessionLocal()
    try:
        try:
            payload = decode_access_token(token)
            user_id = int(payload.get("sub", ""))
        except (jwt.PyJWTError, ValueError):
            await websocket.send_json({"type": "error", "message": "Invalid authentication token."})
            await websocket.close(code=4001)
            return

        user = db.scalar(
            select(User).options(joinedload(User.profile)).where(User.id == user_id, User.is_active.is_(True))
        )
        session = db.scalar(
            select(InterviewSession).where(
                InterviewSession.id == session_id,
                InterviewSession.user_id == user_id,
            )
        )
        if user is None or session is None:
            await websocket.send_json({"type": "error", "message": "Interview session not found."})
            await websocket.close(code=4004)
            return

        selected_voice = voice if voice in ALLOWED_LIVE_VOICES else "Aoede"
        cefr = user.profile.current_cefr_level if user.profile else "B1"
        topics_str = ", ".join(session.focus_topics or ["Software Engineering", "AI/ML"])
        jd_block = f"Job Description / Context: {session.job_description[:900]}\n" if session.job_description else ""

        system_text = (
            "You are Alex Rivera, a sharp, natural, human-sounding interviewer conducting a live 1-on-1 video interview. "
            f"Interview Mode: {session.interview_type}. Focus Topics: {topics_str}. Candidate English Level: {cefr}.\n"
            f"{jd_block}"
            "Rules:\n"
            "1. Speak naturally in international English—warm, conversational, crisp, never robotic or wordy (1 to 3 sentences per turn).\n"
            "2. Start by greeting the candidate by first name briefly and asking Question 1.\n"
            "3. Listen to their answer and cross-question in real time whenever an answer is vague, skips trade-offs/complexity, or lacks concrete metrics.\n"
            "4. If you see them via camera frames, respond naturally as if in a live video call, without lecturing."
        )

        client = genai.Client(
            api_key=settings.gemini_api_key.strip(),
            http_options={"api_version": "v1alpha"},
        )
        live_config = types.LiveConnectConfig(
            response_modalities=[types.Modality.AUDIO],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=selected_voice)
                )
            ),
            system_instruction=types.Content(parts=[types.Part(text=system_text)]),
            input_audio_transcription=types.AudioTranscriptionConfig(),
            output_audio_transcription=types.AudioTranscriptionConfig(),
        )

        captured_turns: List[Dict[str, Any]] = []
        state: Dict[str, Any] = {
            "current_question": "",
            "current_answer": "",
            "answer_started_at": None,
        }
        stop_event = asyncio.Event()

        def _flush_turn() -> None:
            if state["current_answer"].strip():
                dur = (
                    max(3.0, time.monotonic() - state["answer_started_at"])
                    if state["answer_started_at"]
                    else 12.0
                )
                captured_turns.append(
                    {
                        "question": state["current_question"].strip() or "Live Interview Question",
                        "answer": state["current_answer"].strip(),
                        "duration_seconds": round(dur, 1),
                    }
                )
                state["current_question"] = ""
                state["current_answer"] = ""
                state["answer_started_at"] = None

        async with client.aio.live.connect(model="gemini-3.8-live", config=live_config) as live_session:
            await websocket.send_json(
                {"type": "ready", "voice": selected_voice, "model": "gemini-3.8-live"}
            )
            await live_session.send_realtime_input(
                text=f"Greet {user.full_name} briefly and ask your opening {session.interview_type} interview question."
            )

            async def client_to_gemini() -> None:
                try:
                    while not stop_event.is_set():
                        raw_msg = await websocket.receive_text()
                        msg = json.loads(raw_msg)
                        mtype = msg.get("type")
                        if mtype == "audio" and msg.get("data"):
                            pcm_bytes = base64.b64decode(msg["data"])
                            await live_session.send_realtime_input(
                                audio=types.Blob(data=pcm_bytes, mime_type="audio/pcm;rate=16000")
                            )
                        elif mtype == "video" and msg.get("data"):
                            jpg_bytes = base64.b64decode(msg["data"])
                            await live_session.send_realtime_input(
                                video=types.Blob(data=jpg_bytes, mime_type="image/jpeg")
                            )
                        elif mtype == "text" and msg.get("text"):
                            await live_session.send_realtime_input(text=str(msg["text"]))
                        elif mtype == "end":
                            stop_event.set()
                            break
                except WebSocketDisconnect:
                    stop_event.set()
                except Exception:
                    stop_event.set()

            async def gemini_to_client() -> None:
                try:
                    while not stop_event.is_set():
                        async for resp in live_session.receive():
                            if stop_event.is_set():
                                break
                            sc = resp.server_content
                            if not sc:
                                continue

                            if sc.interrupted:
                                await websocket.send_json({"type": "interrupted"})

                            if sc.input_transcription and sc.input_transcription.text:
                                chunk = sc.input_transcription.text
                                if state["answer_started_at"] is None:
                                    state["answer_started_at"] = time.monotonic()
                                state["current_answer"] += chunk
                                await websocket.send_json(
                                    {"type": "user_transcript", "text": chunk}
                                )

                            if sc.model_turn and sc.model_turn.parts:
                                if state["current_answer"].strip():
                                    _flush_turn()
                                for part in sc.model_turn.parts:
                                    if part.inline_data and part.inline_data.data:
                                        b64 = base64.b64encode(part.inline_data.data).decode("ascii")
                                        await websocket.send_json(
                                            {"type": "audio", "data": b64}
                                        )

                            if sc.output_transcription and sc.output_transcription.text:
                                chunk = sc.output_transcription.text
                                state["current_question"] += chunk
                                await websocket.send_json(
                                    {"type": "ai_transcript", "text": chunk}
                                )

                            if sc.turn_complete:
                                await websocket.send_json({"type": "turn_complete"})
                except Exception as exc:
                    if not stop_event.is_set():
                        try:
                            await websocket.send_json(
                                {"type": "error", "message": f"Live stream ended: {exc}"}
                            )
                        except Exception:
                            pass
                    stop_event.set()

            t1 = asyncio.create_task(client_to_gemini())
            t2 = asyncio.create_task(gemini_to_client())
            await asyncio.wait([t1, t2], return_when=asyncio.FIRST_COMPLETED)
            stop_event.set()
            for task in (t1, t2):
                if not task.done():
                    task.cancel()

        _flush_turn()
        if captured_turns:
            await phase456_service.finalize_live_turns(
                db=db, user=user, session_id=session.id, turns=captured_turns
            )
        else:
            phase456_service.finish_interview(db=db, user=user, session_id=session.id)

        try:
            await websocket.send_json({"type": "finalized", "session_id": session.id})
        except Exception:
            pass
    finally:
        db.close()

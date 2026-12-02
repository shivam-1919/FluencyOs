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
import app.db.session as db_session
from app.db.session import get_db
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
MAX_LIVE_CALL_SECONDS = 25 * 60  # 25-minute safety ceiling per call


def _fmt_ts(seconds: float) -> str:
    total = max(0, int(round(seconds)))
    return f"{total // 60:02d}:{total % 60:02d}"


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
    """Real-time bidirectional voice + webcam interview bridge with strict cross-questioning & timestamped transcript."""
    await websocket.accept()
    settings = get_settings()
    if not settings.gemini_api_key.strip():
        await websocket.send_json({"type": "error", "message": "GEMINI_API_KEY is not configured on backend."})
        await websocket.close(code=4003)
        return

    try:
        try:
            payload = decode_access_token(token)
            user_id = int(payload.get("sub", ""))
        except (jwt.PyJWTError, ValueError):
            await websocket.send_json({"type": "error", "message": "Invalid authentication token."})
            await websocket.close(code=4001)
            return

        with db_session.SessionLocal() as db:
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
            if session.status == "completed":
                await websocket.send_json({"type": "error", "message": "This interview session is already completed."})
                await websocket.close(code=4009)
                return

            user_full_name = user.full_name
            cefr = user.profile.current_cefr_level if user.profile else "B1"
            iv_type = session.interview_type
            focus_topics = list(session.focus_topics or ["C++", "DSA", "OS", "DBMS", "Python", "Machine Learning", "Generative AI"])
            jd_raw = session.job_description or ""
            target_session_id = session.id

        selected_voice = voice if voice in ALLOWED_LIVE_VOICES else "Aoede"
        topics_str = ", ".join(focus_topics)
        jd_block = f"Target Job Description / Context: {jd_raw[:900]}\n" if jd_raw else ""

        system_text = (
            "You are Alex Rivera, a strict FAANG-bar Senior Staff Interviewer conducting a real-time 1-on-1 video interview. "
            f"Mode: {iv_type}. Focus Topics: {topics_str}. Candidate English Level: {cefr}.\n"
            f"{jd_block}"
            "Strict Interview Conduct:\n"
            "1. Speak crisp, natural international English (1 to 3 sentences per turn). Never sound scripted or overly polite.\n"
            "2. NEVER give fake praise ('Great answer!' or 'Awesome!') when an answer is vague, short, or textbook-only.\n"
            "3. Ask hard, realistic industry questions—skip easy definitions and probe trade-offs, memory/time complexity, concurrency locks, database indexing/LSM vs B+ trees, OS page faults, or RAG/KV-cache failure modes (or STAR ownership & measurable impact for Behavioral/HR).\n"
            "4. Use the 3-to-5 Depth Probe: whenever the candidate gives a surface-level answer or dodges specifics, immediately cross-question in real time ('Hold on—what is the exact complexity or failure case under 10x load?').\n"
            "5. If the candidate says they don't know, note it neutrally ('Okay, let's move on') and test a different angle."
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

        call_start = time.monotonic()
        captured_turns: List[Dict[str, Any]] = []
        full_transcript: List[Dict[str, Any]] = []
        look_away_moments: List[Dict[str, Any]] = []
        latest_vision_summary: Dict[str, Any] = {}
        state: Dict[str, Any] = {
            "ai_text": "",
            "ai_start": None,
            "ai_end": None,
            "user_text": "",
            "user_start": None,
            "user_last_chunk": None,
            "stuck_moments": [],
            "last_question_for_turn": "",
            "last_look_away_at": -999.0,
            "turn_gen": 0,
        }
        stop_event = asyncio.Event()

        def _flush_ai_to_log() -> None:
            text = state["ai_text"].strip()
            if not text:
                return
            s_sec = state["ai_start"] if state["ai_start"] is not None else 0.0
            e_sec = state["ai_end"] if state["ai_end"] is not None else s_sec
            full_transcript.append(
                {
                    "speaker": "interviewer",
                    "start_time": _fmt_ts(s_sec),
                    "end_time": _fmt_ts(e_sec),
                    "start_sec": round(s_sec, 1),
                    "end_sec": round(e_sec, 1),
                    "text": text,
                }
            )
            state["last_question_for_turn"] = text
            state["ai_text"] = ""
            state["ai_start"] = None
            state["ai_end"] = None

        def _flush_user_turn() -> None:
            text = state["user_text"].strip()
            if not text:
                return
            s_sec = state["user_start"] if state["user_start"] is not None else 0.0
            e_sec = state["user_last_chunk"] if state["user_last_chunk"] is not None else s_sec
            dur = max(2.0, e_sec - s_sec)
            start_lbl = _fmt_ts(s_sec)
            end_lbl = _fmt_ts(e_sec)
            stuck = list(state["stuck_moments"])

            full_transcript.append(
                {
                    "speaker": "candidate",
                    "start_time": start_lbl,
                    "end_time": end_lbl,
                    "start_sec": round(s_sec, 1),
                    "end_sec": round(e_sec, 1),
                    "text": text,
                    "stuck_moments": stuck,
                }
            )
            captured_turns.append(
                {
                    "question": state["last_question_for_turn"] or "Live Interview Question",
                    "answer": text,
                    "duration_seconds": round(dur, 1),
                    "timestamp_label": f"{start_lbl} → {end_lbl}",
                    "stuck_moments": stuck,
                    "hesitation_events": len(stuck),
                    "pause_duration_seconds": round(sum(m["pause_sec"] for m in stuck), 1),
                }
            )
            state["user_text"] = ""
            state["user_start"] = None
            state["user_last_chunk"] = None
            state["stuck_moments"] = []

        live_cm = None
        active_live_model = "gemini-3.8-live"
        last_conn_err: Optional[Exception] = None
        for candidate_model in ("gemini-3.8-live", "gemini-3.1-flash-live-preview"):
            try:
                live_cm = client.aio.live.connect(model=candidate_model, config=live_config)
                live_session = await live_cm.__aenter__()
                active_live_model = candidate_model
                break
            except Exception as conn_exc:
                last_conn_err = conn_exc
                live_cm = None

        if live_cm is None:
            raw_err = str(last_conn_err or "Connection failed")
            if "location is not supported" in raw_err.lower():
                friendly_err = (
                    "Backend server region is geo-blocked by Google Gemini API ('User location is not supported'). "
                    "Recreate your Render Web Service in Region: Oregon (US West) or Ohio (US East)."
                )
            else:
                friendly_err = f"Unable to connect to Gemini Live voice agent: {raw_err}"
            await websocket.send_json({"type": "error", "message": friendly_err})
            await websocket.close(code=1011)
            return

        try:
            await websocket.send_json(
                {"type": "ready", "voice": selected_voice, "model": active_live_model}
            )
            await live_session.send_realtime_input(
                text=(
                    f"Greet {user_full_name} in 1 short sentence and immediately ask a challenging, realistic "
                    f"{iv_type} interview question on {topics_str}."
                )
            )

            async def client_to_gemini() -> None:
                try:
                    while not stop_event.is_set():
                        raw_msg = await websocket.receive_text()
                        if time.monotonic() - call_start >= MAX_LIVE_CALL_SECONDS:
                            await websocket.send_json(
                                {"type": "timeout", "message": "Maximum 25-minute live call duration reached."}
                            )
                            stop_event.set()
                            break
                        msg = json.loads(raw_msg)
                        mtype = msg.get("type")
                        if mtype == "ping":
                            await websocket.send_json({"type": "pong", "elapsed": round(time.monotonic() - call_start, 1)})
                            continue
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
                            typed = str(msg["text"]).strip()
                            if typed:
                                elapsed = time.monotonic() - call_start
                                _flush_ai_to_log()
                                state["user_start"] = elapsed
                                state["user_last_chunk"] = elapsed + 2.0
                                state["user_text"] = typed
                                _flush_user_turn()
                                await websocket.send_json(
                                    {
                                        "type": "user_transcript",
                                        "text": typed,
                                        "timestamp": _fmt_ts(elapsed),
                                    }
                                )
                                await live_session.send_realtime_input(text=typed)
                        elif mtype == "vision_metrics":
                            elapsed = time.monotonic() - call_start
                            latest_vision_summary.update(
                                {
                                    "eye_contact_pct": msg.get("eye_contact_pct", 0.0),
                                    "face_present_pct": msg.get("face_present_pct", 0.0),
                                    "head_stability_pct": msg.get("head_stability_pct", 0.0),
                                }
                            )
                            if (not msg.get("looking_at_camera", True)) and (
                                elapsed - state["last_look_away_at"] >= 5.0
                            ):
                                state["last_look_away_at"] = elapsed
                                look_away_moments.append(
                                    {
                                        "at": _fmt_ts(elapsed),
                                        "hint": str(msg.get("gaze_hint") or "Looked away from camera"),
                                        "face_present": bool(msg.get("face_present", True)),
                                    }
                                )
                        elif mtype == "end":
                            if isinstance(msg.get("vision_summary"), dict):
                                latest_vision_summary.clear()
                                latest_vision_summary.update(msg["vision_summary"])
                            stop_event.set()
                            break
                except WebSocketDisconnect:
                    stop_event.set()
                except Exception as exc:
                    print(f"[FluencyOS LiveWS Client Loop Error] {type(exc).__name__}: {exc}", flush=True)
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

                            elapsed = time.monotonic() - call_start

                            if sc.interrupted:
                                interrupted_gen = state["turn_gen"]
                                state["turn_gen"] += 1
                                await websocket.send_json({"type": "interrupted", "turn_gen": interrupted_gen})

                            if sc.input_transcription and sc.input_transcription.text:
                                _flush_ai_to_log()
                                chunk = sc.input_transcription.text
                                if state["user_start"] is None:
                                    state["user_start"] = elapsed
                                elif state["user_last_chunk"] is not None:
                                    gap = elapsed - state["user_last_chunk"]
                                    if gap >= 1.8:
                                        state["stuck_moments"].append(
                                            {"at": _fmt_ts(elapsed), "pause_sec": round(gap, 1)}
                                        )
                                state["user_last_chunk"] = elapsed
                                state["user_text"] += chunk
                                await websocket.send_json(
                                    {
                                        "type": "user_transcript",
                                        "text": chunk,
                                        "timestamp": _fmt_ts(elapsed),
                                    }
                                )

                            if sc.model_turn and sc.model_turn.parts:
                                if state["user_text"].strip():
                                    _flush_user_turn()
                                if state["ai_start"] is None:
                                    state["ai_start"] = elapsed
                                state["ai_end"] = elapsed
                                for part in sc.model_turn.parts:
                                    if part.inline_data and part.inline_data.data:
                                        b64 = base64.b64encode(part.inline_data.data).decode("ascii")
                                        await websocket.send_json(
                                            {"type": "audio", "data": b64, "turn_gen": state["turn_gen"]}
                                        )

                            if sc.output_transcription and sc.output_transcription.text:
                                chunk = sc.output_transcription.text
                                if state["ai_start"] is None:
                                    state["ai_start"] = elapsed
                                state["ai_end"] = elapsed
                                state["ai_text"] += chunk
                                await websocket.send_json(
                                    {
                                        "type": "ai_transcript",
                                        "text": chunk,
                                        "timestamp": _fmt_ts(elapsed),
                                    }
                                )

                            if sc.turn_complete:
                                _flush_ai_to_log()
                                state["turn_gen"] += 1
                                await websocket.send_json({"type": "turn_complete", "turn_gen": state["turn_gen"]})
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
        finally:
            await live_cm.__aexit__(None, None, None)

        _flush_ai_to_log()
        _flush_user_turn()
        vision_payload = latest_vision_summary if latest_vision_summary else None
        with db_session.SessionLocal() as final_db:
            final_user = final_db.scalar(
                select(User).options(joinedload(User.profile)).where(User.id == user_id)
            )
            if final_user is not None:
                if captured_turns:
                    await phase456_service.finalize_live_turns(
                        db=final_db,
                        user=final_user,
                        session_id=target_session_id,
                        turns=captured_turns,
                        full_transcript=full_transcript,
                        vision_summary=vision_payload,
                        look_away_timeline=look_away_moments,
                    )
                else:
                    phase456_service.finish_interview(
                        db=final_db,
                        user=final_user,
                        session_id=target_session_id,
                        full_transcript=full_transcript,
                        vision_summary=vision_payload,
                        look_away_timeline=look_away_moments,
                    )

        try:
            await websocket.send_json({"type": "finalized", "session_id": target_session_id})
        except Exception:
            pass
    except Exception as outer_exc:
        print(f"[FluencyOS LiveWS Error] {type(outer_exc).__name__}: {outer_exc}", flush=True)
        try:
            await websocket.send_json(
                {"type": "error", "message": "Live interview session ended unexpectedly."}
            )
            await websocket.close(code=1011)
        except Exception:
            pass

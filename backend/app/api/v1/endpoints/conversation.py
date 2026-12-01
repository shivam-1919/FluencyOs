from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.phase4_5_6 import (
    ConversationMessageRequest,
    ConversationMessageResponse,
    ConversationSessionOut,
    ConversationStartRequest,
)
from app.services.phase4_5_6_service import phase456_service

router = APIRouter()


@router.post("/start", response_model=ConversationSessionOut, status_code=201)
async def start_conversation(
    payload: ConversationStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationSessionOut:
    return await phase456_service.start_conversation(
        db=db, user=current_user, payload=payload
    )


@router.post("/{session_id}/message", response_model=ConversationMessageResponse)
async def send_message(
    session_id: str,
    payload: ConversationMessageRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationMessageResponse:
    try:
        return await phase456_service.send_conversation_message(
            db=db, user=current_user, session_id=session_id, payload=payload
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{session_id}/end", response_model=ConversationSessionOut)
async def end_conversation(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationSessionOut:
    try:
        return await phase456_service.end_conversation(
            db=db, user=current_user, session_id=session_id
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/history", response_model=List[ConversationSessionOut])
def get_conversation_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ConversationSessionOut]:
    return phase456_service.list_conversations(db=db, user=current_user)

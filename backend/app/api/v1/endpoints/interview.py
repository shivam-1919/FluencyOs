from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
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

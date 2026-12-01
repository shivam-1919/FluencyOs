from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.phase4_5_6 import (
    SpeakingChallengeResponse,
    SpeakingSessionResponse,
    SpeakingSubmitRequest,
)
from app.services.phase4_5_6_service import phase456_service

router = APIRouter()


@router.get("/challenge", response_model=SpeakingChallengeResponse)
async def get_speaking_challenge(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SpeakingChallengeResponse:
    return await phase456_service.get_speaking_challenge(db=db, user=current_user)


@router.post("/submit", response_model=SpeakingSessionResponse)
async def submit_speaking(
    payload: SpeakingSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SpeakingSessionResponse:
    return await phase456_service.submit_speaking_session(
        db=db, user=current_user, payload=payload
    )


@router.get("/history", response_model=List[SpeakingSessionResponse])
def get_speaking_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[SpeakingSessionResponse]:
    return phase456_service.list_speaking_history(db=db, user=current_user)

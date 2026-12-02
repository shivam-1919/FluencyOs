from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.phase3 import (
    ReadingEvaluationResponse,
    ReadingPassageResponse,
    ReadingSubmitRequest,
)
from app.services.phase3_service import phase3_service

router = APIRouter()


@router.get("/passage", response_model=ReadingPassageResponse)
async def get_reading_passage(
    topic: Optional[str] = Query(default=None),
    level: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
) -> ReadingPassageResponse:
    return await phase3_service.generate_reading_passage(
        user=current_user, topic_override=topic, level_override=level
    )


@router.post("/submit", response_model=ReadingEvaluationResponse)
def submit_reading(
    payload: ReadingSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReadingEvaluationResponse:
    return phase3_service.submit_reading_session(
        db=db, user=current_user, payload=payload
    )

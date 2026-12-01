from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.phase3 import (
    QuizGenerateResponse,
    QuizResultResponse,
    QuizSubmitRequest,
)
from app.services.phase3_service import phase3_service

router = APIRouter()


@router.get("/daily", response_model=QuizGenerateResponse)
async def get_daily_quiz(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QuizGenerateResponse:
    return await phase3_service.generate_daily_quiz(db=db, user=current_user)


@router.post("/submit", response_model=QuizResultResponse)
def submit_daily_quiz(
    payload: QuizSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QuizResultResponse:
    return phase3_service.submit_daily_quiz(db=db, user=current_user, payload=payload)

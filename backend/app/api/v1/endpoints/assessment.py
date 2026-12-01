from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.phase3 import (
    AssessmentResultResponse,
    AssessmentStartResponse,
    AssessmentSubmitRequest,
)
from app.services.phase3_service import phase3_service

router = APIRouter()


@router.get("/questions", response_model=AssessmentStartResponse)
def get_assessment_questions(
    _current_user: User = Depends(get_current_user),
) -> AssessmentStartResponse:
    return phase3_service.get_assessment_questions()


@router.post("/submit", response_model=AssessmentResultResponse)
def submit_assessment(
    payload: AssessmentSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AssessmentResultResponse:
    return phase3_service.submit_assessment(db=db, user=current_user, payload=payload)

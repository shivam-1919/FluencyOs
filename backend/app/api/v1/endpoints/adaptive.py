from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.phase7_8 import AdaptiveInsightResponse
from app.services.adaptive_engine import adaptive_engine

router = APIRouter()


@router.get("/insights", response_model=AdaptiveInsightResponse)
def get_adaptive_insights(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AdaptiveInsightResponse:
    return adaptive_engine.analyze(db=db, user=current_user)


@router.post("/generate-plan", response_model=AdaptiveInsightResponse)
def generate_adaptive_plan(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AdaptiveInsightResponse:
    return adaptive_engine.generate_next_day_plan(db=db, user=current_user)

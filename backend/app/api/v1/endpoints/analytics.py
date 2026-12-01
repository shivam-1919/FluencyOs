from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.phase7_8 import (
    AnalyticsOverviewResponse,
    AnalyticsPeriod,
    MistakeItemOut,
)
from app.services.phase8_service import phase8_service

router = APIRouter()


@router.get("/overview", response_model=AnalyticsOverviewResponse)
def get_analytics_overview(
    period: AnalyticsPeriod = Query(default="weekly"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AnalyticsOverviewResponse:
    return phase8_service.get_analytics_overview(db=db, user=current_user, period=period)


@router.get("/mistakes", response_model=List[MistakeItemOut])
def search_mistakes(
    q: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default="all"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[MistakeItemOut]:
    return phase8_service.search_mistakes(
        db=db, user=current_user, query=q, category=category
    )


@router.patch("/mistakes/{mistake_id}/master", response_model=MistakeItemOut)
def toggle_mistake_mastered(
    mistake_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MistakeItemOut:
    try:
        return phase8_service.toggle_mistake_mastered(
            db=db, user=current_user, mistake_id=mistake_id
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

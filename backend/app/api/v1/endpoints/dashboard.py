from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_current_user_optional
from app.db.session import get_db
from app.models.user import User
from app.schemas.dashboard import (
    CreateTaskRequest,
    DailyTask,
    DashboardResponse,
    DataMode,
    ToggleTaskResponse,
    UpcomingInterview,
    UpdateInterviewTargetRequest,
)
from app.services.dashboard_service import dashboard_service

router = APIRouter()


@router.get("", response_model=DashboardResponse)
def get_dashboard(
    mode: DataMode = Query(default="actual"),
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
) -> DashboardResponse:
    """Return persisted learner dashboard state or flagged demo preview."""
    return dashboard_service.get_dashboard(db=db, user=current_user, mode=mode)


@router.post("/tasks", response_model=DailyTask, status_code=201)
def create_daily_task(
    payload: CreateTaskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyTask:
    """Create and persist a custom learning task for the signed-in learner."""
    return dashboard_service.add_task(db=db, user=current_user, payload=payload)


@router.patch("/tasks/{task_id}/toggle", response_model=ToggleTaskResponse)
def toggle_daily_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ToggleTaskResponse:
    """Toggle completion status of a persisted daily learning task."""
    try:
        result = dashboard_service.toggle_task(db=db, user=current_user, task_id=task_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ToggleTaskResponse(**result)


@router.put("/interview-target", response_model=UpcomingInterview)
def update_interview_target(
    payload: UpdateInterviewTargetRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UpcomingInterview:
    """Update and persist the signed-in learner's upcoming interview focus."""
    return dashboard_service.update_interview_target(
        db=db, user=current_user, payload=payload
    )

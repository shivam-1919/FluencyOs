from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.phase7_8 import VocalExerciseItem, VocalLogOut, VocalLogRequest
from app.services.phase8_service import phase8_service

router = APIRouter()


@router.get("/exercises", response_model=List[VocalExerciseItem])
def list_vocal_exercises(
    _current_user: User = Depends(get_current_user),
) -> List[VocalExerciseItem]:
    return phase8_service.list_vocal_exercises()


@router.post("/log", response_model=VocalLogOut, status_code=201)
def log_vocal_practice(
    payload: VocalLogRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VocalLogOut:
    return phase8_service.log_vocal_exercise(db=db, user=current_user, payload=payload)


@router.get("/history", response_model=List[VocalLogOut])
def get_vocal_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[VocalLogOut]:
    return phase8_service.list_vocal_logs(db=db, user=current_user)

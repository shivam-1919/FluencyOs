from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.phase7_8 import (
    VideoPracticeResultResponse,
    VideoPracticeSubmitRequest,
    VideoResourceOut,
)
from app.services.phase8_service import phase8_service

router = APIRouter()


@router.get("", response_model=List[VideoResourceOut])
def list_videos(
    _current_user: User = Depends(get_current_user),
) -> List[VideoResourceOut]:
    return phase8_service.list_videos()


@router.post("/submit", response_model=VideoPracticeResultResponse)
async def submit_video_practice(
    payload: VideoPracticeSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VideoPracticeResultResponse:
    try:
        return await phase8_service.submit_video_practice(
            db=db, user=current_user, payload=payload
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import LearnerProfile, User
from app.schemas.profile import LearnerProfileResponse, UpdateProfileRequest

router = APIRouter()


def _to_profile_response(user: User, profile: LearnerProfile) -> LearnerProfileResponse:
    provider_pref = profile.ai_provider_preference
    if provider_pref not in ("gemini", "ollama", "auto"):
        provider_pref = "gemini"
    return LearnerProfileResponse(
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        background=profile.background,
        career_tracks=profile.career_tracks or [],
        technical_topics=profile.technical_topics or [],
        learning_goals=profile.learning_goals or [],
        accent_preference=profile.accent_preference,
        daily_goal_minutes=profile.daily_goal_minutes,
        target_role=profile.target_role,
        ai_provider_preference=provider_pref,
        current_cefr_level=profile.current_cefr_level,
        general_english_score=profile.general_english_score,
        interview_readiness_score=profile.interview_readiness_score,
        streak_days=profile.streak_days,
        updated_at=profile.updated_at,
    )


@router.get("", response_model=LearnerProfileResponse)
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LearnerProfileResponse:
    """Fetch the authenticated learner's persistent profile."""
    profile = current_user.profile
    if profile is None:
        profile = LearnerProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return _to_profile_response(current_user, profile)


@router.put("", response_model=LearnerProfileResponse)
def update_profile(
    payload: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LearnerProfileResponse:
    """Update learner preferences, CS/AI-ML topics, daily goal, and accent preferences."""
    profile = current_user.profile
    if profile is None:
        profile = LearnerProfile(user_id=current_user.id)
        db.add(profile)
        db.flush()

    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.background is not None:
        profile.background = payload.background.strip()
    if payload.career_tracks is not None:
        profile.career_tracks = [item.strip() for item in payload.career_tracks if item.strip()]
    if payload.technical_topics is not None:
        profile.technical_topics = [item.strip() for item in payload.technical_topics if item.strip()]
    if payload.learning_goals is not None:
        profile.learning_goals = [item.strip() for item in payload.learning_goals if item.strip()]
    if payload.accent_preference is not None:
        profile.accent_preference = payload.accent_preference.strip()
    if payload.daily_goal_minutes is not None:
        profile.daily_goal_minutes = payload.daily_goal_minutes
    if payload.target_role is not None:
        profile.target_role = payload.target_role.strip()
    if payload.ai_provider_preference is not None:
        profile.ai_provider_preference = payload.ai_provider_preference

    db.commit()
    db.refresh(current_user)
    db.refresh(profile)
    return _to_profile_response(current_user, profile)

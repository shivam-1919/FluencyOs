"""Authentication, user provisioning, and profile seeding service."""

from datetime import date
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import DailyTaskItem, InterviewTarget, LearnerProfile, User
from app.schemas.auth import AuthTokenResponse, LoginRequest, RegisterRequest, UserSummary


STARTER_TASKS = [
    {
        "title": "Complete baseline CEFR diagnostic assessment",
        "module": "Initial Assessment",
        "route": "/assessment",
        "duration_minutes": 15,
        "focus_area": "Baseline Calibration",
    },
    {
        "title": "Read aloud: Designing Low-Latency C++ Systems",
        "module": "Reading Studio",
        "route": "/reading",
        "duration_minutes": 10,
        "focus_area": "Pronunciation & Pacing",
    },
    {
        "title": "Explain an AI/ML project trade-off in 90 seconds",
        "module": "Speaking Studio",
        "route": "/speaking",
        "duration_minutes": 8,
        "focus_area": "Structured Delivery",
    },
    {
        "title": "Daily grammar & technical phrasing drill",
        "module": "Daily Quiz",
        "route": "/quiz",
        "duration_minutes": 7,
        "focus_area": "Grammar Accuracy",
    },
]


def seed_user_workspace(db: Session, user: User) -> None:
    """Create initial tasks and default interview target for a newly registered learner."""
    today = date.today()
    for item in STARTER_TASKS:
        db.add(
            DailyTaskItem(
                id=f"task-{uuid.uuid4().hex[:10]}",
                user_id=user.id,
                title=item["title"],
                module=item["module"],
                route=item["route"],
                duration_minutes=item["duration_minutes"],
                focus_area=item["focus_area"],
                completed=False,
                is_custom=False,
                task_date=today,
            )
        )

    db.add(
        InterviewTarget(
            user_id=user.id,
            title="AI/ML & Software Engineering Mock",
            interview_type="Technical",
            focus_topics=user.profile.technical_topics[:6]
            if user.profile and user.profile.technical_topics
            else ["C++", "DSA", "OOP", "Python", "Machine Learning", "Generative AI"],
            scheduled_label="Not scheduled yet",
        )
    )


def register_user(db: Session, payload: RegisterRequest) -> AuthTokenResponse:
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise ValueError("An account with this email already exists.")

    user = User(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        is_active=True,
    )
    db.add(user)
    db.flush()

    profile = LearnerProfile(
        user_id=user.id,
        background=payload.background.strip() or "Computer Science Engineering",
        career_tracks=payload.career_tracks or ["Software Development", "AI / ML Engineering"],
        technical_topics=payload.technical_topics
        or ["C++", "DSA", "OOP", "DBMS", "OS", "Python", "Machine Learning", "NLP", "Generative AI"],
        daily_goal_minutes=payload.daily_goal_minutes,
    )
    db.add(profile)
    db.flush()
    db.refresh(user)

    seed_user_workspace(db, user)
    db.commit()
    db.refresh(user)

    token = create_access_token(subject=str(user.id), extra_claims={"email": user.email})
    return AuthTokenResponse(
        access_token=token,
        user=UserSummary(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            is_active=user.is_active,
            created_at=user.created_at,
        ),
    )


def authenticate_user(db: Session, payload: LoginRequest) -> AuthTokenResponse:
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise PermissionError("Invalid email or password.")
    if not user.is_active:
        raise PermissionError("This learner account is inactive.")

    token = create_access_token(subject=str(user.id), extra_claims={"email": user.email})
    return AuthTokenResponse(
        access_token=token,
        user=UserSummary(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            is_active=user.is_active,
            created_at=user.created_at,
        ),
    )

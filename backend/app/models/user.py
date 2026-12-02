from datetime import date, datetime, timezone
from typing import List, Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    profile: Mapped[Optional["LearnerProfile"]] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    interview_target: Mapped[Optional["InterviewTarget"]] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    daily_tasks: Mapped[List["DailyTaskItem"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    study_logs: Mapped[List["StudyLog"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class LearnerProfile(Base):
    __tablename__ = "learner_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    background: Mapped[str] = mapped_column(
        String(160), default="Computer Science Engineering", nullable=False
    )
    career_tracks: Mapped[List[str]] = mapped_column(
        JSON, default=lambda: ["Software Development", "AI / ML Engineering"], nullable=False
    )
    technical_topics: Mapped[List[str]] = mapped_column(
        JSON,
        default=lambda: [
            "C++",
            "DSA",
            "OOP",
            "DBMS",
            "OS",
            "Python",
            "Machine Learning",
            "NLP",
            "Generative AI",
        ],
        nullable=False,
    )
    learning_goals: Mapped[List[str]] = mapped_column(
        JSON,
        default=lambda: [
            "Fluency",
            "Grammar",
            "Vocabulary",
            "Pronunciation",
            "Confidence",
            "Interview Communication",
        ],
        nullable=False,
    )
    accent_preference: Mapped[str] = mapped_column(
        String(120), default="Natural International English", nullable=False
    )
    daily_goal_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    target_role: Mapped[str] = mapped_column(
        String(120), default="Software / AI-ML Engineer", nullable=False
    )
    ai_provider_preference: Mapped[str] = mapped_column(
        String(40), default="gemini", nullable=False
    )
    current_cefr_level: Mapped[str] = mapped_column(
        String(32), default="Unassessed", nullable=False
    )
    general_english_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    interview_readiness_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    streak_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="profile")


class DailyTaskItem(Base):
    __tablename__ = "daily_tasks"
    __table_args__ = (Index("ix_daily_tasks_user_date", "user_id", "task_date"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    module: Mapped[str] = mapped_column(String(60), nullable=False)
    route: Mapped[str] = mapped_column(String(80), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    focus_area: Mapped[str] = mapped_column(String(80), nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_custom: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    task_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user: Mapped["User"] = relationship(back_populates="daily_tasks")


class InterviewTarget(Base):
    __tablename__ = "interview_targets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    title: Mapped[str] = mapped_column(
        String(160), default="AI/ML & Software Engineering Mock", nullable=False
    )
    interview_type: Mapped[str] = mapped_column(
        String(40), default="Technical", nullable=False
    )
    focus_topics: Mapped[List[str]] = mapped_column(
        JSON,
        default=lambda: ["C++", "DSA", "OOP", "Python", "Machine Learning", "GenAI"],
        nullable=False,
    )
    scheduled_label: Mapped[str] = mapped_column(
        String(80), default="Not scheduled yet", nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="interview_target")


class StudyLog(Base):
    __tablename__ = "study_logs"
    __table_args__ = (Index("ix_study_logs_user_date", "user_id", "log_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    log_date: Mapped[date] = mapped_column(Date, default=date.today, index=True, nullable=False)
    minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    source: Mapped[str] = mapped_column(String(60), default="daily_task", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user: Mapped["User"] = relationship(back_populates="study_logs")

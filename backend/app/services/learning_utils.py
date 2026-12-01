"""Shared persistence helpers for skills, CEFR estimation, mistake spaced repetition, and study logs."""

from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.learning import InterviewSession, MistakeLog, SkillScoreRecord
from app.models.user import LearnerProfile, StudyLog, User


def score_to_cefr(score: int) -> str:
    if score >= 88:
        return "C2"
    if score >= 76:
        return "C1"
    if score >= 63:
        return "B2"
    if score >= 48:
        return "B1"
    if score >= 32:
        return "A2"
    return "A1"


def upsert_skill_score(
    db: Session,
    user_id: int,
    skill_key: str,
    score: int,
    confidence_label: str = "measured",
    note: str = "",
) -> SkillScoreRecord:
    clamped = max(0, min(100, int(round(score))))
    existing = db.scalar(
        select(SkillScoreRecord).where(
            SkillScoreRecord.user_id == user_id,
            SkillScoreRecord.skill_key == skill_key,
        )
    )
    if existing is None:
        existing = SkillScoreRecord(
            user_id=user_id,
            skill_key=skill_key,
            score=clamped,
            confidence_label=confidence_label,
            note=note[:200],
        )
        db.add(existing)
    else:
        # Smooth weighted update so new sessions move the needle realistically
        existing.score = int(round(existing.score * 0.4 + clamped * 0.6))
        existing.confidence_label = confidence_label
        if note:
            existing.note = note[:200]
    db.flush()
    return existing


def recalculate_profile_scores(db: Session, user: User) -> None:
    """Recompute General English score separately from Interview Readiness score."""
    profile = user.profile
    if profile is None:
        profile = LearnerProfile(user_id=user.id)
        db.add(profile)
        db.flush()

    skills = list(
        db.scalars(select(SkillScoreRecord).where(SkillScoreRecord.user_id == user.id))
    )
    if skills:
        avg_general = int(round(sum(s.score for s in skills) / len(skills)))
        profile.general_english_score = avg_general
        profile.current_cefr_level = score_to_cefr(avg_general)

    completed_interviews = list(
        db.scalars(
            select(InterviewSession).where(
                InterviewSession.user_id == user.id,
                InterviewSession.status == "completed",
                InterviewSession.overall_score.is_not(None),
            )
        )
    )
    if completed_interviews:
        avg_iv = int(
            round(
                sum(iv.overall_score for iv in completed_interviews if iv.overall_score is not None)
                / len(completed_interviews)
            )
        )
        profile.interview_readiness_score = avg_iv


def record_mistake(
    db: Session,
    user_id: int,
    source_module: str,
    category: str,
    prompt_context: str,
    original_text: str,
    corrected_text: str,
    explanation: str = "",
) -> MistakeLog:
    now = datetime.now(timezone.utc)
    normalized_orig = original_text.strip()
    existing = db.scalar(
        select(MistakeLog).where(
            MistakeLog.user_id == user_id,
            MistakeLog.original_text == normalized_orig,
            MistakeLog.category == category,
        )
    )
    if existing is not None:
        existing.repeat_count += 1
        existing.repetitions = 0
        existing.interval_days = 1
        existing.next_review_at = now
        existing.mastered = False
        existing.last_seen_at = now
        if corrected_text.strip():
            existing.corrected_text = corrected_text.strip()
        if explanation.strip():
            existing.explanation = explanation.strip()
        return existing

    entry = MistakeLog(
        user_id=user_id,
        source_module=source_module,
        category=category,
        prompt_context=prompt_context[:300],
        original_text=normalized_orig,
        corrected_text=corrected_text.strip(),
        explanation=explanation.strip(),
        repeat_count=1,
        repetitions=0,
        interval_days=1,
        next_review_at=now,
        mastered=False,
        created_at=now,
        last_seen_at=now,
    )
    db.add(entry)
    return entry


def apply_spaced_repetition_review(mistake: MistakeLog, is_correct: bool) -> None:
    now = datetime.now(timezone.utc)
    mistake.last_seen_at = now
    if is_correct:
        mistake.repetitions += 1
        intervals = [1, 3, 7, 14, 30]
        idx = min(mistake.repetitions, len(intervals) - 1)
        mistake.interval_days = intervals[idx]
        mistake.next_review_at = now + timedelta(days=mistake.interval_days)
        if mistake.repetitions >= 3:
            mistake.mastered = True
    else:
        mistake.repeat_count += 1
        mistake.repetitions = 0
        mistake.interval_days = 1
        mistake.next_review_at = now + timedelta(days=1)
        mistake.mastered = False


def log_study_minutes(db: Session, user: User, minutes: int, source: str) -> None:
    safe_minutes = max(1, int(round(minutes)))
    today = date.today()
    db.add(
        StudyLog(
            user_id=user.id,
            log_date=today,
            minutes=safe_minutes,
            source=source,
        )
    )
    db.flush()

    # Recompute streak from distinct study dates ending today
    distinct_dates = sorted(
        {
            row
            for row in db.scalars(
                select(StudyLog.log_date).where(StudyLog.user_id == user.id)
            )
        },
        reverse=True,
    )
    streak = 0
    cursor = today
    for d in distinct_dates:
        if d == cursor:
            streak += 1
            cursor = cursor - timedelta(days=1)
        elif d < cursor:
            break
    if user.profile is not None:
        user.profile.streak_days = streak


def get_skill_map(db: Session, user_id: int) -> Dict[str, SkillScoreRecord]:
    rows = list(
        db.scalars(select(SkillScoreRecord).where(SkillScoreRecord.user_id == user_id))
    )
    return {row.skill_key: row for row in rows}

"""Database-backed Dashboard service integrating live skills, study logs, and adaptive recommendations."""

from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.learning import InterviewSession, SpeakingSession
from app.models.user import DailyTaskItem, InterviewTarget, LearnerProfile, StudyLog, User
from app.schemas.dashboard import (
    CreateTaskRequest,
    DailyTask,
    DashboardResponse,
    DataMode,
    LearnerProfileSummary,
    ProviderSummary,
    Recommendation,
    SkillScore,
    UpcomingInterview,
    UpdateInterviewTargetRequest,
    WeeklyActivityPoint,
)
from app.services.adaptive_engine import adaptive_engine
from app.services.ai_provider import get_ai_provider
from app.services.learning_utils import get_skill_map

ROUTE_MAP = {
    "Dashboard": "/",
    "Initial Assessment": "/assessment",
    "Reading Studio": "/reading",
    "Speaking Studio": "/speaking",
    "AI Conversation": "/conversation",
    "Interview Studio": "/interview",
    "Interview Evaluation": "/evaluation",
    "Video Learning": "/videos",
    "Daily Quiz": "/quiz",
    "Progress Analytics": "/analytics",
    "Vocal Exercises": "/vocal",
}

SKILL_LABELS = [
    ("fluency", "Fluency", "Awaiting speaking recording"),
    ("grammar", "Grammar", "Awaiting assessment or quiz"),
    ("vocabulary", "Vocabulary", "Awaiting baseline diagnostic"),
    ("pronunciation", "Pronunciation", "Awaiting reading aloud check"),
    ("listening", "Listening", "Awaiting listening prompt"),
    ("reading", "Reading", "Awaiting reading passage"),
]


class DashboardService:
    """Persists tasks, study minutes, and interview targets per user in SQLite/PostgreSQL."""

    def get_dashboard(
        self,
        db: Session,
        user: Optional[User],
        mode: DataMode = "actual",
    ) -> DashboardResponse:
        pref_provider = (
            user.profile.ai_provider_preference if user and user.profile else None
        )
        provider_status = get_ai_provider(preferred=pref_provider).status()
        provider = ProviderSummary(
            active_provider=provider_status.active_provider,
            model=provider_status.model,
            configured=provider_status.configured,
            note=provider_status.note,
        )

        if user is None:
            return self._guest_or_preview_dashboard(provider=provider, mode=mode)

        adaptive_engine.ensure_daily_tasks_for_today(db, user)
        profile = user.profile or LearnerProfile(user_id=user.id)
        today = date.today()
        tasks_rows = list(
            db.scalars(
                select(DailyTaskItem)
                .where(
                    DailyTaskItem.user_id == user.id,
                    (DailyTaskItem.task_date == today) | (DailyTaskItem.completed.is_(False)),
                )
                .order_by(DailyTaskItem.task_date.desc(), DailyTaskItem.created_at.asc())
            )
        )
        tasks = [
            DailyTask(
                id=row.id,
                title=row.title,
                module=row.module,
                route=row.route,
                duration_minutes=row.duration_minutes,
                focus_area=row.focus_area,
                completed=row.completed,
                is_custom=row.is_custom,
            )
            for row in tasks_rows
        ]

        target_row = user.interview_target
        interview = (
            UpcomingInterview(
                title=target_row.title,
                interview_type=target_row.interview_type,
                focus_topics=target_row.focus_topics or [],
                scheduled_label=target_row.scheduled_label,
                readiness_estimate=profile.interview_readiness_score,
                is_sample=False,
            )
            if target_row is not None
            else UpcomingInterview(
                title="AI/ML & Software Engineering Mock",
                interview_type="Technical",
                focus_topics=(profile.technical_topics or ["C++", "DSA", "Python", "Machine Learning"])[:6],
                scheduled_label="Not scheduled yet",
                readiness_estimate=profile.interview_readiness_score,
                is_sample=False,
            )
        )

        learner = LearnerProfileSummary(
            name=user.full_name,
            background=profile.background,
            career_tracks=profile.career_tracks or [],
            technical_topics=profile.technical_topics or [],
            accent_preference=profile.accent_preference,
        )

        today = date.today()
        week_start = today - timedelta(days=6)
        week_start_dt = datetime.now(timezone.utc) - timedelta(days=7)

        logs = list(
            db.scalars(
                select(StudyLog).where(
                    StudyLog.user_id == user.id,
                    StudyLog.log_date >= week_start,
                )
            )
        )
        speaking_rows = list(
            db.scalars(
                select(SpeakingSession).where(
                    SpeakingSession.user_id == user.id,
                    SpeakingSession.created_at >= week_start_dt,
                )
            )
        )
        interview_rows = list(
            db.scalars(
                select(InterviewSession).where(
                    InterviewSession.user_id == user.id,
                    InterviewSession.status == "completed",
                    InterviewSession.created_at >= week_start_dt,
                )
            )
        )

        minutes_by_day: Dict[date, int] = {}
        for log in logs:
            minutes_by_day[log.log_date] = minutes_by_day.get(log.log_date, 0) + log.minutes

        fluency_by_day: Dict[date, List[int]] = {}
        for sp in speaking_rows:
            dt = sp.created_at if sp.created_at.tzinfo else sp.created_at.replace(tzinfo=timezone.utc)
            d = dt.astimezone().date()
            fluency_by_day.setdefault(d, []).append(sp.fluency_score)

        interview_by_day: Dict[date, List[int]] = {}
        for iv in interview_rows:
            if iv.overall_score is not None:
                dt = iv.created_at if iv.created_at.tzinfo else iv.created_at.replace(tzinfo=timezone.utc)
                d = dt.astimezone().date()
                interview_by_day.setdefault(d, []).append(iv.overall_score)

        completed_task_minutes = sum(t.duration_minutes for t in tasks if t.completed)
        today_minutes = max(minutes_by_day.get(today, 0), completed_task_minutes)

        if mode == "preview":
            return self._preview_payload(
                learner=learner,
                provider=provider,
                tasks=tasks,
                interview=interview,
                today_minutes=max(22, today_minutes),
                daily_goal=profile.daily_goal_minutes,
            )

        weekly_activity: List[WeeklyActivityPoint] = []
        for offset in range(6, -1, -1):
            day_date = today - timedelta(days=offset)
            mins = today_minutes if day_date == today else minutes_by_day.get(day_date, 0)
            fl_list = fluency_by_day.get(day_date, [])
            iv_list = interview_by_day.get(day_date, [])
            weekly_activity.append(
                WeeklyActivityPoint(
                    day=day_date.strftime("%a"),
                    minutes=mins,
                    fluency_score=int(round(sum(fl_list) / len(fl_list))) if fl_list else None,
                    interview_score=int(round(sum(iv_list) / len(iv_list))) if iv_list else None,
                )
            )

        skill_map = get_skill_map(db, user.id)
        skill_scores: List[SkillScore] = []
        for key, label, default_note in SKILL_LABELS:
            rec = skill_map.get(key)
            if rec is not None:
                skill_scores.append(
                    SkillScore(
                        key=key,
                        label=label,
                        score=rec.score,
                        status="assessed",
                        note=rec.note or f"Updated ({rec.confidence_label})",
                    )
                )
            else:
                skill_scores.append(
                    SkillScore(
                        key=key,
                        label=label,
                        score=None,
                        status="unassessed",
                        note=default_note,
                    )
                )

        assessed = profile.current_cefr_level != "Unassessed"
        notice = (
            f"ACTUAL LEARNER DATA ({user.email}): Persisted in database. "
            + (
                f"Calibrated CEFR: {profile.current_cefr_level}."
                if assessed
                else "Complete Initial Assessment to calibrate your baseline CEFR level."
            )
        )

        recommendations = adaptive_engine.build_dashboard_recommendations(db, user)

        return DashboardResponse(
            mode="actual",
            is_demo_preview=False,
            data_notice=notice,
            learner=learner,
            provider=provider,
            current_cefr_level=profile.current_cefr_level,
            general_english_score=profile.general_english_score,
            interview_readiness_score=profile.interview_readiness_score,
            streak_days=profile.streak_days,
            today_minutes=today_minutes,
            daily_goal_minutes=profile.daily_goal_minutes,
            skill_scores=skill_scores,
            weekly_activity=weekly_activity,
            daily_tasks=tasks,
            upcoming_interview=interview,
            recommendations=recommendations,
        )

    def toggle_task(self, db: Session, user: User, task_id: str) -> Dict[str, object]:
        task = db.scalar(
            select(DailyTaskItem).where(
                DailyTaskItem.id == task_id,
                DailyTaskItem.user_id == user.id,
            )
        )
        if task is None:
            raise KeyError(f"Task '{task_id}' not found")

        task.completed = not task.completed
        db.commit()
        db.refresh(task)

        all_tasks = list(
            db.scalars(select(DailyTaskItem).where(DailyTaskItem.user_id == user.id))
        )
        completed_count = sum(1 for t in all_tasks if t.completed)
        return {
            "task": DailyTask(
                id=task.id,
                title=task.title,
                module=task.module,
                route=task.route,
                duration_minutes=task.duration_minutes,
                focus_area=task.focus_area,
                completed=task.completed,
                is_custom=task.is_custom,
            ),
            "completed_count": completed_count,
            "total_count": len(all_tasks),
        }

    def add_task(self, db: Session, user: User, payload: CreateTaskRequest) -> DailyTask:
        new_task = DailyTaskItem(
            id=f"custom-{uuid.uuid4().hex[:8]}",
            user_id=user.id,
            title=payload.title.strip(),
            module=payload.module,
            route=ROUTE_MAP.get(payload.module, "/speaking"),
            duration_minutes=payload.duration_minutes,
            focus_area=payload.focus_area.strip(),
            completed=False,
            is_custom=True,
            task_date=date.today(),
        )
        db.add(new_task)
        db.commit()
        db.refresh(new_task)
        return DailyTask(
            id=new_task.id,
            title=new_task.title,
            module=new_task.module,
            route=new_task.route,
            duration_minutes=new_task.duration_minutes,
            focus_area=new_task.focus_area,
            completed=new_task.completed,
            is_custom=new_task.is_custom,
        )

    def update_interview_target(
        self, db: Session, user: User, payload: UpdateInterviewTargetRequest
    ) -> UpcomingInterview:
        topics = [t.strip() for t in payload.focus_topics if t.strip()]
        target = db.scalar(
            select(InterviewTarget).where(InterviewTarget.user_id == user.id)
        )
        if target is None:
            target = InterviewTarget(user_id=user.id)
            db.add(target)

        target.title = payload.title.strip()
        target.interview_type = payload.interview_type
        target.focus_topics = topics or ["C++", "DSA", "Python", "Machine Learning"]
        target.scheduled_label = payload.scheduled_label.strip() or "Target: Next Session"
        db.commit()
        db.refresh(target)

        readiness = user.profile.interview_readiness_score if user.profile else None
        return UpcomingInterview(
            title=target.title,
            interview_type=target.interview_type,
            focus_topics=target.focus_topics,
            scheduled_label=target.scheduled_label,
            readiness_estimate=readiness,
            is_sample=False,
        )

    def _guest_or_preview_dashboard(
        self, provider: ProviderSummary, mode: DataMode
    ) -> DashboardResponse:
        learner = LearnerProfileSummary(
            name="Guest Learner",
            background="Computer Science Engineering",
            career_tracks=["Software Development", "AI / ML Engineering"],
            technical_topics=[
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
            accent_preference="Natural International English",
        )
        interview = UpcomingInterview(
            title="AI/ML & Software Engineering Mock",
            interview_type="Technical",
            focus_topics=["C++", "DSA", "OOP", "Python", "Machine Learning", "Generative AI"],
            scheduled_label="Sign in to customize & save",
            readiness_estimate=None,
            is_sample=False,
        )
        if mode == "preview":
            return self._preview_payload(
                learner=learner,
                provider=provider,
                tasks=[],
                interview=interview,
                today_minutes=22,
                daily_goal=30,
            )
        return DashboardResponse(
            mode="actual",
            is_demo_preview=False,
            data_notice=(
                "ACTUAL LEARNER DATA (Not signed in): Sign in or create a learner account "
                "to persist assessments, speech sessions, interviews, and adaptive plans."
            ),
            learner=learner,
            provider=provider,
            current_cefr_level="Unassessed",
            general_english_score=None,
            interview_readiness_score=None,
            streak_days=0,
            today_minutes=0,
            daily_goal_minutes=30,
            skill_scores=[
                SkillScore(key=k, label=lbl, score=None, status="unassessed", note=note)
                for k, lbl, note in SKILL_LABELS
            ],
            weekly_activity=[
                WeeklyActivityPoint(day=d, minutes=0, fluency_score=None, interview_score=None)
                for d in ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
            ],
            daily_tasks=[],
            upcoming_interview=interview,
            recommendations=[
                Recommendation(
                    id="rec-signin",
                    title="Create your FluencyOS account",
                    reason="Every assessment, speaking recording, interview evaluation, and spaced-repetition mistake is saved to your account.",
                    action_label="Sign In / Register",
                    target_route="/auth",
                    priority="high",
                    tag="Get Started",
                )
            ],
        )

    def _preview_payload(
        self,
        learner: LearnerProfileSummary,
        provider: ProviderSummary,
        tasks: List[DailyTask],
        interview: UpcomingInterview,
        today_minutes: int,
        daily_goal: int,
    ) -> DashboardResponse:
        return DashboardResponse(
            mode="preview",
            is_demo_preview=True,
            data_notice=(
                "SAMPLE PREVIEW DATA: Illustrative scores and charts shown to preview "
                "the interface. Switch to Actual Data to view your real database progress."
            ),
            learner=learner,
            provider=provider,
            current_cefr_level="B1+ (Sample)",
            general_english_score=68,
            interview_readiness_score=61,
            streak_days=5,
            today_minutes=today_minutes,
            daily_goal_minutes=daily_goal,
            skill_scores=[
                SkillScore(key="fluency", label="Fluency", score=66, status="sample", note="Sample: ~128 WPM, moderate hesitation"),
                SkillScore(key="grammar", label="Grammar", score=71, status="sample", note="Sample: Watch article & tense consistency"),
                SkillScore(key="vocabulary", label="Vocabulary", score=74, status="sample", note="Sample: Strong CS terms, expand connectors"),
                SkillScore(key="pronunciation", label="Pronunciation", score=65, status="sample", note="Sample: Clear international stress patterns"),
                SkillScore(key="listening", label="Listening", score=72, status="sample", note="Sample: High comprehension on tech talks"),
                SkillScore(key="reading", label="Reading", score=76, status="sample", note="Sample: Accurate technical passage parsing"),
            ],
            weekly_activity=[
                WeeklyActivityPoint(day="Mon", minutes=20, fluency_score=61, interview_score=55),
                WeeklyActivityPoint(day="Tue", minutes=28, fluency_score=63, interview_score=57),
                WeeklyActivityPoint(day="Wed", minutes=18, fluency_score=64, interview_score=58),
                WeeklyActivityPoint(day="Thu", minutes=32, fluency_score=65, interview_score=60),
                WeeklyActivityPoint(day="Fri", minutes=25, fluency_score=66, interview_score=60),
                WeeklyActivityPoint(day="Sat", minutes=35, fluency_score=67, interview_score=61),
                WeeklyActivityPoint(day="Sun", minutes=today_minutes, fluency_score=68, interview_score=61),
            ],
            daily_tasks=tasks,
            upcoming_interview=UpcomingInterview(
                title=interview.title,
                interview_type=interview.interview_type,
                focus_topics=interview.focus_topics,
                scheduled_label=(
                    interview.scheduled_label
                    if interview.scheduled_label != "Not scheduled yet"
                    else "Tomorrow · 7:00 PM (Sample)"
                ),
                readiness_estimate=61,
                is_sample=True,
            ),
            recommendations=[
                Recommendation(
                    id="rec-1",
                    title="Reduce filler pauses in system design explanations",
                    reason="Sample profile flags 'uh/like' spikes when switching between C++ memory model and API architecture.",
                    action_label="Open Speaking Studio",
                    target_route="/speaking",
                    priority="high",
                    tag="Sample Adaptive Insight",
                ),
                Recommendation(
                    id="rec-2",
                    title="Practice concise STAR framing for GenAI project deep-dives",
                    reason="Keep project motivation under 45 seconds before diving into RAG evaluation metrics.",
                    action_label="Open Interview Studio",
                    target_route="/interview",
                    priority="medium",
                    tag="Interview Prep",
                ),
            ],
        )


dashboard_service = DashboardService()

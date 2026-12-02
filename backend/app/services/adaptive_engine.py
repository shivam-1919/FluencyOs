"""Phase 7: Adaptive Learning Engine analyzing performance, stuck points, mispronounced words, and spaced repetition."""

from datetime import date, datetime, timezone
from typing import List
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.learning import (
    InterviewAnswer,
    InterviewSession,
    MistakeLog,
    QuizAttempt,
    ReadingSession,
    SkillScoreRecord,
    SpeakingSession,
)
from app.models.user import DailyTaskItem, User
from app.schemas.dashboard import Recommendation
from app.schemas.phase7_8 import AdaptiveInsightResponse
from app.services.learning_utils import recalculate_profile_scores

CEFR_ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"]


class AdaptiveEngine:
    """Analyzes learner activity across modules to adapt task complexity and spaced repetition."""

    def _next_cefr_step(self, current: str) -> str:
        if current not in CEFR_ORDER:
            return "B1"
        idx = CEFR_ORDER.index(current)
        return CEFR_ORDER[min(len(CEFR_ORDER) - 1, idx + 1)]

    def maybe_advance_cefr_level(self, db: Session, user: User) -> str:
        """Gradually step up CEFR complexity when recent performance consistently exceeds 78%."""
        profile = user.profile
        if profile is None:
            return "Unassessed"
        current = profile.current_cefr_level
        if current == "Unassessed":
            return current

        recent_quizzes = list(
            db.scalars(
                select(QuizAttempt.score_pct)
                .where(QuizAttempt.user_id == user.id)
                .order_by(QuizAttempt.created_at.desc())
                .limit(2)
            )
        )
        recent_speaking = list(
            db.scalars(
                select(SpeakingSession.fluency_score)
                .where(SpeakingSession.user_id == user.id)
                .order_by(SpeakingSession.created_at.desc())
                .limit(2)
            )
        )
        recent_reading = list(
            db.scalars(
                select(ReadingSession.accuracy_pct)
                .where(ReadingSession.user_id == user.id)
                .order_by(ReadingSession.created_at.desc())
                .limit(2)
            )
        )
        combined = recent_quizzes + recent_speaking + recent_reading
        if len(combined) >= 3 and (sum(combined) / len(combined)) >= 78 and current != "C2":
            profile.current_cefr_level = self._next_cefr_step(current)
            db.flush()
        return profile.current_cefr_level

    def analyze(self, db: Session, user: User) -> AdaptiveInsightResponse:
        recalculate_profile_scores(db, user)
        cefr = self.maybe_advance_cefr_level(db, user)
        profile = user.profile

        skills = list(
            db.scalars(
                select(SkillScoreRecord)
                .where(SkillScoreRecord.user_id == user.id)
                .order_by(SkillScoreRecord.score.asc())
            )
        )
        weakest = [s.skill_key for s in skills[:2]] if skills else ["baseline-assessment"]

        now = datetime.now(timezone.utc)
        due_mistakes = list(
            db.scalars(
                select(MistakeLog)
                .where(
                    MistakeLog.user_id == user.id,
                    MistakeLog.mastered.is_(False),
                    MistakeLog.next_review_at <= now,
                )
                .order_by(MistakeLog.repeat_count.desc())
            )
        )

        repeated_top = [
            f"{m.original_text} -> {m.corrected_text} (x{m.repeat_count})"
            for m in due_mistakes[:3]
        ]

        if cefr in ("C1", "C2"):
            difficulty = "Advanced (Executive & Nuanced Architecture)"
        elif cefr in ("B1", "B2"):
            difficulty = "Intermediate (Structured Reasoning & Fluency)"
        elif cefr in ("A1", "A2"):
            difficulty = "Foundational (Core Sentence Clarity & Confidence)"
        else:
            difficulty = "Calibration Needed (Complete Initial Assessment)"

        summary = (
            f"CEFR: {cefr}. Weakest areas: {', '.join(weakest)}. "
            f"{len(due_mistakes)} mistake(s) due for spaced-repetition review."
        )

        return AdaptiveInsightResponse(
            cefr_level=cefr,
            general_english_score=profile.general_english_score if profile else None,
            interview_readiness_score=profile.interview_readiness_score if profile else None,
            weakest_skills=weakest,
            due_revision_count=len(due_mistakes),
            repeated_mistakes_top=repeated_top,
            recommended_difficulty=difficulty,
            summary=summary,
        )

    def _build_personalized_task_specs(
        self, db: Session, user: User, insight: AdaptiveInsightResponse
    ) -> List[dict]:
        topics = (
            user.profile.technical_topics
            if user.profile and user.profile.technical_topics
            else ["C++", "DSA", "Python", "Machine Learning", "Generative AI"]
        )
        focus_topic = topics[date.today().toordinal() % len(topics)]
        level_label = insight.cefr_level if insight.cefr_level != "Unassessed" else "Baseline"

        # 1. Inspect mispronounced / missed words from Reading Studio
        pronunciation_mistakes = list(
            db.scalars(
                select(MistakeLog)
                .where(
                    MistakeLog.user_id == user.id,
                    MistakeLog.category == "pronunciation",
                    MistakeLog.mastered.is_(False),
                )
                .order_by(MistakeLog.repeat_count.desc(), MistakeLog.last_seen_at.desc())
                .limit(3)
            )
        )
        missed_words = [m.original_text for m in pronunciation_mistakes]

        # 2. Inspect where the learner got stuck (hesitations / high fillers)
        stuck_speaking = db.scalar(
            select(SpeakingSession)
            .where(
                SpeakingSession.user_id == user.id,
                (SpeakingSession.hesitation_events >= 2) | (SpeakingSession.filler_count >= 3),
            )
            .order_by(SpeakingSession.created_at.desc())
            .limit(1)
        )
        stuck_interview = db.scalar(
            select(InterviewAnswer)
            .join(InterviewSession, InterviewAnswer.session_id == InterviewSession.id)
            .where(
                InterviewSession.user_id == user.id,
                (InterviewAnswer.hesitation_events >= 2) | (InterviewAnswer.word_count < 15),
            )
            .order_by(InterviewAnswer.created_at.desc())
            .limit(1)
        )

        specs: List[dict] = []

        if insight.cefr_level == "Unassessed":
            specs.append(
                {
                    "title": "Complete baseline CEFR diagnostic assessment (A1–C2)",
                    "module": "Initial Assessment",
                    "route": "/assessment",
                    "duration_minutes": 12,
                    "focus_area": "Baseline Calibration",
                }
            )

        # Daily Reading Task (targets mispronounced words if any exist!)
        if missed_words:
            specs.append(
                {
                    "title": f"Reading & pronunciation fix ({level_label}): practice '{', '.join(missed_words)}'",
                    "module": "Reading Studio",
                    "route": "/reading",
                    "duration_minutes": 10,
                    "focus_area": "Pronunciation Recovery",
                }
            )
        else:
            specs.append(
                {
                    "title": f"Read aloud ({level_label}): {focus_topic} passage & pacing check",
                    "module": "Reading Studio",
                    "route": "/reading",
                    "duration_minutes": 10,
                    "focus_area": "Reading Fluency & WPM",
                }
            )

        # Daily Speaking Task (targets topic where user got stuck if any!)
        if stuck_speaking is not None:
            specs.append(
                {
                    "title": f"Speaking retry (cut pauses & fillers on '{stuck_speaking.prompt_title[:42]}')",
                    "module": "Speaking Studio",
                    "route": "/speaking",
                    "duration_minutes": 10,
                    "focus_area": "Hesitation & Word Selection",
                }
            )
        else:
            specs.append(
                {
                    "title": f"Speaking challenge ({level_label}): explain {focus_topic} clearly in 60s",
                    "module": "Speaking Studio",
                    "route": "/speaking",
                    "duration_minutes": 8,
                    "focus_area": "Fluency & Word Choice",
                }
            )

        # Daily Quiz Task (targets due spaced-repetition mistakes)
        if insight.due_revision_count > 0:
            specs.append(
                {
                    "title": f"Daily Quiz ({level_label}): revise {insight.due_revision_count} past mistake(s) & word choice",
                    "module": "Daily Quiz",
                    "route": "/quiz",
                    "duration_minutes": 8,
                    "focus_area": "Spaced-Repetition Quiz",
                }
            )
        else:
            specs.append(
                {
                    "title": f"Daily Quiz ({level_label}): grammar, word selection & situational drill",
                    "module": "Daily Quiz",
                    "route": "/quiz",
                    "duration_minutes": 7,
                    "focus_area": "Grammar & Vocabulary",
                }
            )

        # Progressive Conversation / Interview Task (targets interview hesitations/short answers first)
        if stuck_interview is not None:
            specs.append(
                {
                    "title": f"Interview retry: expand structured depth on '{stuck_interview.question_text[:45]}'",
                    "module": "Interview Studio",
                    "route": "/interview",
                    "duration_minutes": 12,
                    "focus_area": "Interview Depth & Hesitation Control",
                }
            )
        elif insight.cefr_level in ("A1", "A2", "Unassessed"):
            specs.append(
                {
                    "title": "5-turn everyday conversation to build natural confidence",
                    "module": "AI Conversation",
                    "route": "/conversation",
                    "duration_minutes": 8,
                    "focus_area": "Basic-to-Natural Flow",
                }
            )
        else:
            specs.append(
                {
                    "title": f"Adaptive {focus_topic} interview or professional sync ({level_label})",
                    "module": "Interview Studio",
                    "route": "/interview",
                    "duration_minutes": 12,
                    "focus_area": "Advanced Delivery",
                }
            )

        return specs

    def ensure_daily_tasks_for_today(self, db: Session, user: User) -> None:
        """Automatically generate today's adaptive daily task set when a new day starts."""
        today = date.today()
        today_tasks = list(
            db.scalars(
                select(DailyTaskItem).where(
                    DailyTaskItem.user_id == user.id,
                    DailyTaskItem.task_date == today,
                )
            )
        )
        if today_tasks:
            return

        insight = self.analyze(db, user)
        specs = self._build_personalized_task_specs(db, user, insight)
        for spec in specs:
            db.add(
                DailyTaskItem(
                    id=f"day-{uuid.uuid4().hex[:9]}",
                    user_id=user.id,
                    title=spec["title"],
                    module=spec["module"],
                    route=spec["route"],
                    duration_minutes=spec["duration_minutes"],
                    focus_area=spec["focus_area"],
                    completed=False,
                    is_custom=False,
                    task_date=today,
                )
            )
        db.commit()

    def generate_next_day_plan(self, db: Session, user: User) -> AdaptiveInsightResponse:
        insight = self.analyze(db, user)
        today = date.today()
        pending_rows = list(
            db.scalars(
                select(DailyTaskItem).where(
                    DailyTaskItem.user_id == user.id,
                    DailyTaskItem.completed.is_(False),
                )
            )
        )
        existing_titles = {row.title for row in pending_rows}
        existing_today_pairs = {
            (row.module, row.focus_area) for row in pending_rows if row.task_date == today
        }

        specs = self._build_personalized_task_specs(db, user, insight)
        added = 0
        for spec in specs:
            if spec["title"] in existing_titles or (spec["module"], spec["focus_area"]) in existing_today_pairs:
                continue
            db.add(
                DailyTaskItem(
                    id=f"adap-{uuid.uuid4().hex[:8]}",
                    user_id=user.id,
                    title=spec["title"],
                    module=spec["module"],
                    route=spec["route"],
                    duration_minutes=spec["duration_minutes"],
                    focus_area=spec["focus_area"],
                    completed=False,
                    is_custom=False,
                    task_date=today,
                )
            )
            existing_titles.add(spec["title"])
            existing_today_pairs.add((spec["module"], spec["focus_area"]))
            added += 1

        db.commit()
        insight.generated_tasks_count = added
        return insight

    def build_dashboard_recommendations(
        self, db: Session, user: User
    ) -> List[Recommendation]:
        insight = self.analyze(db, user)
        recs: List[Recommendation] = []

        if insight.cefr_level == "Unassessed":
            recs.append(
                Recommendation(
                    id="rec-assess",
                    title="Complete your CEFR Baseline Assessment",
                    reason="Evaluates grammar, vocabulary, reading, listening, speaking, and pronunciation to calibrate difficulty.",
                    action_label="Start Assessment",
                    target_route="/assessment",
                    priority="high",
                    tag="Step 1",
                )
            )

        if insight.due_revision_count > 0:
            recs.append(
                Recommendation(
                    id="rec-revise",
                    title=f"Revise {insight.due_revision_count} due mistake(s) via spaced repetition",
                    reason="Daily Quiz automatically prioritizes errors and mispronounced words from prior sessions.",
                    action_label="Open Daily Quiz",
                    target_route="/quiz",
                    priority="high",
                    tag="Spaced Repetition",
                )
            )

        last_speaking = db.scalar(
            select(SpeakingSession)
            .where(SpeakingSession.user_id == user.id)
            .order_by(SpeakingSession.created_at.desc())
            .limit(1)
        )
        if last_speaking and (last_speaking.filler_count >= 3 or last_speaking.hesitation_events >= 2):
            recs.append(
                Recommendation(
                    id="rec-fillers",
                    title=f"Reduce pauses & fillers ({last_speaking.hesitation_events} pauses, {last_speaking.filler_count} fillers)",
                    reason="Retry structured speaking drills to turn hesitations into calm 0.5s silent pauses.",
                    action_label="Practice Speaking",
                    target_route="/speaking",
                    priority="medium",
                    tag="Fluency Focus",
                )
            )

        if insight.interview_readiness_score is None:
            recs.append(
                Recommendation(
                    id="rec-iv",
                    title="Run your first CS / AI-ML mock interview",
                    reason="Tracks your separate Interview Readiness score across technical correctness and delivery.",
                    action_label="Open Interview Studio",
                    target_route="/interview",
                    priority="medium",
                    tag="Interview Track",
                )
            )

        if len(recs) < 3:
            recs.append(
                Recommendation(
                    id="rec-videos",
                    title="Watch today's English podcast or movie clip",
                    reason="Build natural listening rhythm, vocabulary, and speaking summaries in Video Learning.",
                    action_label="Open Video Learning",
                    target_route="/videos",
                    priority="low",
                    tag="Daily Immersion",
                )
            )

        return recs[:3]


adaptive_engine = AdaptiveEngine()

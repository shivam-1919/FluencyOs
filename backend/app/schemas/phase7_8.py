from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


# --- Phase 7: Adaptive Learning Engine ---
class AdaptiveInsightResponse(BaseModel):
    cefr_level: str
    general_english_score: Optional[int] = None
    interview_readiness_score: Optional[int] = None
    weakest_skills: List[str]
    due_revision_count: int
    repeated_mistakes_top: List[str]
    recommended_difficulty: str
    generated_tasks_count: int = 0
    summary: str


# --- Phase 8: Video Learning ---
class VideoVocabItem(BaseModel):
    term: str
    meaning: str
    example: str


class VideoQuestionItem(BaseModel):
    id: str
    prompt: str
    options: List[str]


class VideoResourceOut(BaseModel):
    id: str
    title: str
    speaker: str
    category: str
    format_tag: str = "Talk"
    is_daily_pick: bool = False
    duration_label: str
    embed_url: str
    watch_url: str
    transcript_excerpt: str
    vocabulary: List[VideoVocabItem]
    questions: List[VideoQuestionItem]


class VideoPracticeSubmitRequest(BaseModel):
    video_id: str
    answers: Dict[str, int] = Field(default_factory=dict)
    summary_transcript: str = Field(default="")
    summary_duration_seconds: float = Field(default=30.0, ge=1.0)


class VideoPracticeResultResponse(BaseModel):
    id: int
    video_id: str
    comprehension_score: int
    summary_wpm: float
    summary_feedback: Dict[str, Any]
    created_at: datetime


# --- Phase 8: Vocal Exercises ---
class VocalExerciseItem(BaseModel):
    id: str
    name: str
    category: str
    duration_seconds: int
    instructions: List[str]
    safety_note: str


class VocalLogRequest(BaseModel):
    exercise_id: str
    exercise_name: str
    duration_seconds: int = Field(..., ge=5, le=1800)
    notes: str = Field(default="", max_length=240)


class VocalLogOut(BaseModel):
    id: int
    exercise_id: str
    exercise_name: str
    duration_seconds: int
    notes: str
    created_at: datetime


# --- Phase 8: Progress Analytics ---
AnalyticsPeriod = Literal["daily", "weekly", "monthly"]


class TrendPoint(BaseModel):
    label: str
    minutes: int
    fluency_score: Optional[int] = None
    interview_score: Optional[int] = None
    hesitation_events: int = 0


class MistakeItemOut(BaseModel):
    id: int
    source_module: str
    category: str
    prompt_context: str
    original_text: str
    corrected_text: str
    explanation: str
    repeat_count: int
    mastered: bool
    next_review_at: datetime
    last_seen_at: datetime


class AnalyticsOverviewResponse(BaseModel):
    period: AnalyticsPeriod
    general_english_score: Optional[int] = None
    interview_readiness_score: Optional[int] = None
    cefr_level: str
    total_speaking_minutes: float
    completed_tasks_count: int
    today_summary: Dict[str, Any] = Field(default_factory=dict)
    sessions_count: Dict[str, int]
    skill_breakdown: List[Dict[str, Any]]
    trend: List[TrendPoint]

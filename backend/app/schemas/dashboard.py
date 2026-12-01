from typing import List, Literal, Optional
from pydantic import BaseModel, Field


DataMode = Literal["actual", "preview"]


class ProviderSummary(BaseModel):
    active_provider: str
    model: str
    configured: bool
    note: str


class SkillScore(BaseModel):
    key: str
    label: str
    score: Optional[int] = Field(default=None, ge=0, le=100)
    status: Literal["unassessed", "assessed", "sample"]
    note: str


class DailyTask(BaseModel):
    id: str
    title: str
    module: str
    route: str
    duration_minutes: int
    focus_area: str
    completed: bool = False
    is_custom: bool = False


class CreateTaskRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=120)
    module: str = Field(default="Speaking Studio", max_length=60)
    duration_minutes: int = Field(default=10, ge=1, le=120)
    focus_area: str = Field(default="General Fluency", max_length=60)


class ToggleTaskResponse(BaseModel):
    task: DailyTask
    completed_count: int
    total_count: int


class WeeklyActivityPoint(BaseModel):
    day: str
    minutes: int
    fluency_score: Optional[int] = None
    interview_score: Optional[int] = None


class UpcomingInterview(BaseModel):
    title: str
    interview_type: Literal["Technical", "HR", "Behavioral", "Project-Based", "Pressure"]
    focus_topics: List[str]
    scheduled_label: str
    readiness_estimate: Optional[int] = Field(default=None, ge=0, le=100)
    is_sample: bool = False


class UpdateInterviewTargetRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=120)
    interview_type: Literal["Technical", "HR", "Behavioral", "Project-Based", "Pressure"]
    focus_topics: List[str] = Field(default_factory=list, max_length=8)
    scheduled_label: str = Field(default="Target: Next Session", max_length=60)


class Recommendation(BaseModel):
    id: str
    title: str
    reason: str
    action_label: str
    target_route: str
    priority: Literal["high", "medium", "low"]
    tag: str


class LearnerProfileSummary(BaseModel):
    name: str
    background: str
    career_tracks: List[str]
    technical_topics: List[str]
    accent_preference: str


class DashboardResponse(BaseModel):
    mode: DataMode
    is_demo_preview: bool
    data_notice: str
    learner: LearnerProfileSummary
    provider: ProviderSummary
    current_cefr_level: str
    general_english_score: Optional[int] = None
    interview_readiness_score: Optional[int] = None
    streak_days: int
    today_minutes: int
    daily_goal_minutes: int
    skill_scores: List[SkillScore]
    weekly_activity: List[WeeklyActivityPoint]
    daily_tasks: List[DailyTask]
    upcoming_interview: UpcomingInterview
    recommendations: List[Recommendation]

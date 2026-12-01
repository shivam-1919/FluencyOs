from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class LearnerProfileResponse(BaseModel):
    user_id: int
    email: EmailStr
    full_name: str
    background: str
    career_tracks: List[str]
    technical_topics: List[str]
    learning_goals: List[str]
    accent_preference: str
    daily_goal_minutes: int
    target_role: str
    ai_provider_preference: Literal["gemini", "ollama", "auto"]
    current_cefr_level: str
    general_english_score: Optional[int] = None
    interview_readiness_score: Optional[int] = None
    streak_days: int
    updated_at: datetime


class UpdateProfileRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    background: Optional[str] = Field(default=None, min_length=2, max_length=160)
    career_tracks: Optional[List[str]] = Field(default=None, max_length=10)
    technical_topics: Optional[List[str]] = Field(default=None, max_length=20)
    learning_goals: Optional[List[str]] = Field(default=None, max_length=12)
    accent_preference: Optional[str] = Field(default=None, min_length=2, max_length=120)
    daily_goal_minutes: Optional[int] = Field(default=None, ge=5, le=240)
    target_role: Optional[str] = Field(default=None, min_length=2, max_length=120)
    ai_provider_preference: Optional[Literal["gemini", "ollama", "auto"]] = None

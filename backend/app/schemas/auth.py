from datetime import datetime
from typing import List
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    background: str = Field(default="Computer Science Engineering", max_length=160)
    career_tracks: List[str] = Field(
        default_factory=lambda: ["Software Development", "AI / ML Engineering"]
    )
    technical_topics: List[str] = Field(
        default_factory=lambda: [
            "C++",
            "DSA",
            "OOP",
            "DBMS",
            "OS",
            "Python",
            "Machine Learning",
            "NLP",
            "Generative AI",
        ]
    )
    daily_goal_minutes: int = Field(default=30, ge=5, le=240)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserSummary(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    is_active: bool
    created_at: datetime


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserSummary

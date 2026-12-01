from fastapi import APIRouter

from app.api.v1.endpoints import (
    adaptive,
    analytics,
    assessment,
    auth,
    conversation,
    dashboard,
    health,
    interview,
    profile,
    quiz,
    reading,
    speaking,
    speech,
    videos,
    vocal,
)

api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(profile.router, prefix="/profile", tags=["profile"])
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["dashboard"])
api_router.include_router(assessment.router, prefix="/assessment", tags=["assessment"])
api_router.include_router(reading.router, prefix="/reading", tags=["reading"])
api_router.include_router(quiz.router, prefix="/quiz", tags=["quiz"])
api_router.include_router(speaking.router, prefix="/speaking", tags=["speaking"])
api_router.include_router(speech.router, prefix="/speech", tags=["speech"])
api_router.include_router(conversation.router, prefix="/conversation", tags=["conversation"])
api_router.include_router(interview.router, prefix="/interview", tags=["interview"])
api_router.include_router(adaptive.router, prefix="/adaptive", tags=["adaptive"])
api_router.include_router(videos.router, prefix="/videos", tags=["videos"])
api_router.include_router(vocal.router, prefix="/vocal", tags=["vocal"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["analytics"])

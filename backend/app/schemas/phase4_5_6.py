from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


# --- Phase 4: Speaking Studio ---
class SpeakingChallengeResponse(BaseModel):
    title: str
    category: str
    prompt_text: str
    target_duration_seconds: int
    hints: List[str]
    source: str


class SpeakingSubmitRequest(BaseModel):
    prompt_title: str
    prompt_text: str
    category: str = "Technical Communication"
    transcript: str = Field(..., min_length=1)
    duration_seconds: float = Field(..., gt=0.0)
    hesitation_events: int = Field(default=0, ge=0)
    pause_duration_seconds: float = Field(default=0.0, ge=0.0)


class SpeakingSessionResponse(BaseModel):
    id: int
    prompt_title: str
    category: str
    transcript: str
    duration_seconds: float
    word_count: int
    wpm: float
    filler_count: int
    filler_breakdown: Dict[str, int]
    hesitation_events: int
    pause_duration_seconds: float
    vocabulary_diversity: float
    fluency_score: int
    corrected_answer: str
    grammar_feedback: List[Dict[str, Any]]
    word_selection_feedback: List[Dict[str, Any]] = Field(default_factory=list)
    stronger_alternatives: List[str]
    coaching_tips: List[str]
    created_at: datetime


# --- Phase 5: AI Conversation ---
ScenarioType = Literal["everyday", "social", "professional", "opinion"]


class ConversationStartRequest(BaseModel):
    scenario_type: ScenarioType = "professional"
    topic: str = Field(default="", max_length=180)


class ConversationTurnOut(BaseModel):
    id: int
    role: str
    content: str
    created_at: datetime


class ConversationSessionOut(BaseModel):
    id: str
    scenario_type: str
    topic: str
    status: str
    turn_count: int
    turns: List[ConversationTurnOut] = Field(default_factory=list)
    feedback_report: Optional[Dict[str, Any]] = None
    created_at: datetime
    ended_at: Optional[datetime] = None


class ConversationMessageRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)


class ConversationMessageResponse(BaseModel):
    session_id: str
    user_turn: ConversationTurnOut
    assistant_turn: ConversationTurnOut
    turn_count: int


# --- Phase 6: AI Interview Studio & Evaluation ---
InterviewMode = Literal["HR", "Technical", "Behavioral", "Project-Based", "Pressure"]


class InterviewStartRequest(BaseModel):
    title: str = Field(default="Software & AI/ML Mock Interview", max_length=180)
    interview_type: InterviewMode = "Technical"
    job_description: str = Field(default="", max_length=5000)
    focus_topics: List[str] = Field(default_factory=list, max_length=10)


class InterviewStartResponse(BaseModel):
    session_id: str
    title: str
    interview_type: str
    focus_topics: List[str]
    current_question_index: int
    question_text: str
    is_follow_up: bool = False
    interaction_notice: str


class InterviewAnswerRequest(BaseModel):
    question_index: int = Field(..., ge=1)
    question_text: str
    is_follow_up: bool = False
    transcript: str = Field(..., min_length=1)
    duration_seconds: float = Field(..., gt=0.0)
    hesitation_events: int = Field(default=0, ge=0)
    pause_duration_seconds: float = Field(default=0.0, ge=0.0)


class InterviewAnswerOut(BaseModel):
    id: int
    question_index: int
    question_text: str
    is_follow_up: bool
    transcript: str
    duration_seconds: float
    word_count: int
    wpm: float
    hesitation_events: int
    pause_duration_seconds: float
    filler_words: Dict[str, int]
    metrics_json: Dict[str, Any]
    corrected_answer: str
    stronger_alternative: str
    mistakes: List[Dict[str, Any]]
    improvements: List[str]
    created_at: datetime


class InterviewAnswerResponse(BaseModel):
    evaluation: InterviewAnswerOut
    has_next_question: bool
    next_question_index: Optional[int] = None
    next_question_text: Optional[str] = None
    next_is_follow_up: bool = False
    challenge_reason: Optional[str] = None


class InterviewSessionDetail(BaseModel):
    id: str
    title: str
    interview_type: str
    job_description: str
    focus_topics: List[str]
    status: str
    overall_score: Optional[int] = None
    technical_score: Optional[int] = None
    communication_score: Optional[int] = None
    summary_report: Optional[Dict[str, Any]] = None
    answers: List[InterviewAnswerOut] = Field(default_factory=list)
    created_at: datetime
    ended_at: Optional[datetime] = None

from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class AssessmentQuestion(BaseModel):
    id: str
    section: str  # grammar | vocabulary | reading | listening
    prompt: str
    passage: Optional[str] = None
    audio_script: Optional[str] = None
    options: List[str]


class AssessmentStartResponse(BaseModel):
    questions: List[AssessmentQuestion]
    read_aloud_sentence: str
    speaking_prompt: str


class AssessmentSubmitRequest(BaseModel):
    answers: Dict[str, int] = Field(default_factory=dict)
    read_aloud_transcript: str = Field(default="")
    read_aloud_duration_seconds: float = Field(default=8.0, ge=0.0)
    speaking_transcript: str = Field(default="")
    speaking_duration_seconds: float = Field(default=30.0, ge=0.0)


class AssessmentResultResponse(BaseModel):
    id: int
    cefr_level: str
    overall_score: int
    grammar_score: int
    vocabulary_score: int
    reading_score: int
    listening_score: int
    speaking_score: int
    pronunciation_estimate: int
    summary_notes: str
    created_at: datetime


class DifficultWord(BaseModel):
    word: str
    syllables: str
    tip: str


class ReadingPassageResponse(BaseModel):
    title: str
    cefr_level: str
    topic: str
    passage_text: str
    word_count: int
    difficult_words: List[DifficultWord]
    source: str


class ReadingSubmitRequest(BaseModel):
    title: str
    cefr_level: str
    topic: str
    passage_text: str
    spoken_transcript: str = Field(default="")
    duration_seconds: float = Field(default=20.0, ge=1.0)
    pause_count: int = Field(default=0, ge=0)
    difficult_words: List[DifficultWord] = Field(default_factory=list)


class ReadingEvaluationResponse(BaseModel):
    id: int
    wpm: float
    pause_count: int
    accuracy_pct: int
    missed_words: List[str]
    feedback_notes: str
    pronunciation_note: str
    created_at: datetime


class QuizQuestion(BaseModel):
    id: str
    category: str
    prompt: str
    audio_script: Optional[str] = None
    options: List[str]
    is_revision: bool = False
    mistake_id: Optional[int] = None


class QuizGenerateResponse(BaseModel):
    questions: List[QuizQuestion]
    revision_count: int


class QuizSubmitRequest(BaseModel):
    question_ids: List[str]
    answers: Dict[str, int]


class QuizQuestionFeedback(BaseModel):
    id: str
    correct: bool
    selected_index: Optional[int] = None
    correct_index: int
    explanation: str


class QuizResultResponse(BaseModel):
    attempt_id: int
    total_questions: int
    correct_count: int
    score_pct: int
    used_revision_items: int
    feedback: List[QuizQuestionFeedback]
    created_at: datetime

"""Phase 8 services: Video Learning, Independent Vocal Exercises, and Progress Analytics."""

from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.learning import (
    InterviewSession,
    MistakeLog,
    QuizAttempt,
    ReadingSession,
    SkillScoreRecord,
    SpeakingSession,
    VideoPracticeLog,
    VocalExerciseLog,
)
from app.models.user import DailyTaskItem, StudyLog, User
from app.schemas.phase7_8 import (
    AnalyticsOverviewResponse,
    AnalyticsPeriod,
    MistakeItemOut,
    TrendPoint,
    VideoPracticeResultResponse,
    VideoPracticeSubmitRequest,
    VideoResourceOut,
    VocalExerciseItem,
    VocalLogOut,
    VocalLogRequest,
)
from app.services.learning_utils import log_study_minutes, recalculate_profile_scores
from app.services.speech_analyzer import analyze_speaking_response

CURATED_VIDEOS: List[Dict[str, Any]] = [
    {
        "id": "vid-ted-attention",
        "title": "How to Speak So That People Want to Listen",
        "speaker": "Julian Treasure · TED",
        "category": "TED Talk · Delivery & Vocal Presence",
        "format_tag": "TED Talk",
        "duration_label": "9:58",
        "embed_url": "https://www.youtube-nocookie.com/embed/eIho2S0ZahI",
        "watch_url": "https://www.youtube.com/watch?v=eIho2S0ZahI",
        "transcript_excerpt": (
            "The human voice is the instrument we all play. Powerful speaking avoids gossip, judging, "
            "negativity, complaining, and excuses, and relies on honesty, authenticity, integrity, and love—plus "
            "register, timbre, prosody, pace, pitch, and volume."
        ),
        "vocabulary": [
            {"term": "prosody", "meaning": "Rhythm, stress, and intonation pattern in speech", "example": "Varying prosody keeps technical explanations engaging."},
            {"term": "authenticity", "meaning": "Being genuine and credible in how you communicate", "example": "Interviewers trust authenticity over memorized scripts."},
            {"term": "articulation", "meaning": "Clear formation of distinct consonant and vowel sounds", "example": "Clean articulation helps international teammates follow complex terms."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "Why does the speaker emphasize 'prosody' in vocal communication?",
                "options": [
                    "It makes speech faster without pausing",
                    "Melodic variation prevents monotone delivery and aids comprehension",
                    "It replaces the need for preparation",
                ],
                "correct": 1,
            },
            {
                "id": "vq2",
                "prompt": "Which vocal tool helps emphasize a critical architectural point?",
                "options": [
                    "Speaking as fast as possible",
                    "Using deliberate silence and controlled pace",
                    "Repeating filler words",
                ],
                "correct": 1,
            },
        ],
    },
    {
        "id": "vid-podcast-lex-ai",
        "title": "AI Safety, Reasoning & Long-Form Technical Dialogue",
        "speaker": "Lex Fridman Podcast #368",
        "category": "Podcast · Deep Technical Conversation",
        "format_tag": "Podcast",
        "duration_label": "Podcast Clip",
        "embed_url": "https://www.youtube-nocookie.com/embed/AaTRHFaaPG8",
        "watch_url": "https://www.youtube.com/watch?v=AaTRHFaaPG8",
        "transcript_excerpt": (
            "In long-form AI podcasts, speakers slow down to define terms precisely, challenge assumptions politely, "
            "and separate empirical observations from hypothetical risks."
        ),
        "vocabulary": [
            {"term": "empirical", "meaning": "Based on observed data or experiments rather than pure theory", "example": "We saw empirical latency gains after switching to C++."},
            {"term": "nuance", "meaning": "Subtle distinction in meaning or argument", "example": "Capturing nuance shows senior engineering maturity."},
            {"term": "assumption", "meaning": "Something accepted as true without proof yet", "example": "Let's state our traffic assumptions before designing the cache."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "How do experienced podcast guests handle complex AI disagreements?",
                "options": [
                    "By interrupting with buzzwords",
                    "By defining terms clearly and separating evidence from assumptions",
                    "By speaking as quickly as possible",
                ],
                "correct": 1,
            },
        ],
    },
    {
        "id": "vid-movie-princess",
        "title": "Learn English with Movie Scenes: Everyday Phrasal Verbs & Tone",
        "speaker": "Learn English With TV Series",
        "category": "Movie Clip · Natural Everyday Dialogue",
        "format_tag": "Movie Clip",
        "duration_label": "Scene Lesson",
        "embed_url": "https://www.youtube-nocookie.com/embed/3atH6jkZsr4",
        "watch_url": "https://www.youtube.com/watch?v=3atH6jkZsr4",
        "transcript_excerpt": (
            "Movie dialogues help learners hear natural contractions, connected speech, and emotional tone shifts "
            "that textbooks rarely teach."
        ),
        "vocabulary": [
            {"term": "connected speech", "meaning": "How words link smoothly in fast natural conversation", "example": "Listening to movie scenes trains your ear for connected speech."},
            {"term": "turn out", "meaning": "To result or end up in a particular way", "example": "The experiment turned out better than we expected."},
            {"term": "catch up", "meaning": "To reconnect and share recent updates", "example": "Let's catch up after the afternoon standup."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "What is the main benefit of studying movie scene breakdowns?",
                "options": [
                    "Memorizing rigid textbook grammar tables",
                    "Hearing natural rhythm, idioms, and connected speech in context",
                    "Avoiding listening practice",
                ],
                "correct": 1,
            },
        ],
    },
    {
        "id": "vid-series-dialogue",
        "title": "Learn English with Series Dialogue: Expressive Storytelling",
        "speaker": "Learn English With TV Series",
        "category": "Web-Series Clip · Idioms & Listening",
        "format_tag": "Web-Series",
        "duration_label": "Series Clip",
        "embed_url": "https://www.youtube-nocookie.com/embed/1EcEfTnlcCg",
        "watch_url": "https://www.youtube.com/watch?v=1EcEfTnlcCg",
        "transcript_excerpt": (
            "Series episodes pack vivid action verbs, dramatic pauses, and conversational reactions that build "
            "listening stamina and natural phrasing."
        ),
        "vocabulary": [
            {"term": "resilience", "meaning": "Ability to recover quickly from setbacks", "example": "System resilience matters as much as raw speed."},
            {"term": "hold back", "meaning": "To hesitate or restrain yourself from acting or speaking", "example": "Don't hold back when clarifying ambiguous interview questions."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "Why does expressive series dialogue help speaking fluency?",
                "options": [
                    "It demonstrates natural pacing, stress, and emotional emphasis",
                    "It teaches only silent reading",
                    "It removes all verbs from sentences",
                ],
                "correct": 0,
            },
        ],
    },
    {
        "id": "vid-stanford-comm",
        "title": "Think Fast, Talk Smart: Spontaneous Communication",
        "speaker": "Matt Abrahams · Stanford GSB",
        "category": "Communication Talk · Interviews & Pressure",
        "format_tag": "Communication Talk",
        "duration_label": "58:18",
        "embed_url": "https://www.youtube-nocookie.com/embed/HAnw168huqA",
        "watch_url": "https://www.youtube.com/watch?v=HAnw168huqA",
        "transcript_excerpt": (
            "When put on the spot in an interview, structure frees your mind: use Problem–Solution–Benefit or "
            "What–So What–Now What so you never ramble."
        ),
        "vocabulary": [
            {"term": "framework", "meaning": "A repeatable mental structure for organizing spoken ideas", "example": "What-So What-Now What is a crisp framework for pressure interviews."},
            {"term": "concise", "meaning": "Expressing much in few clear words", "example": "Aim for concise answers under 90 seconds before pausing for follow-ups."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "What helps prevent rambling when answering unexpected questions?",
                "options": [
                    "Speaking without pausing for 5 minutes",
                    "Using a simple spoken structure like What–So What–Now What",
                    "Avoiding eye contact",
                ],
                "correct": 1,
            },
        ],
    },
    {
        "id": "vid-ai-transformers",
        "title": "Transformers, the Tech Behind LLMs",
        "speaker": "3Blue1Brown",
        "category": "Technical Explanation · AI/ML",
        "format_tag": "Tech & AI",
        "duration_label": "27:13",
        "embed_url": "https://www.youtube-nocookie.com/embed/wjZofJX0v4M",
        "watch_url": "https://www.youtube.com/watch?v=wjZofJX0v4M",
        "transcript_excerpt": (
            "Deep learning models transform input tokens into high-dimensional embedding vectors. "
            "Through attention blocks, words exchange context so the final vector predicts the next token distribution."
        ),
        "vocabulary": [
            {"term": "high-dimensional", "meaning": "Represented across many numerical feature axes", "example": "Embeddings live in a high-dimensional vector space."},
            {"term": "context window", "meaning": "Maximum span of tokens a transformer attends to simultaneously", "example": "Longer context windows allow multi-document reasoning."},
            {"term": "distribution", "meaning": "Probability assignment across possible next outcomes", "example": "The softmax layer outputs a probability distribution over vocabulary tokens."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "What happens inside attention blocks according to the excerpt?",
                "options": [
                    "Tokens are deleted to save RAM",
                    "Tokens exchange contextual information to refine their representations",
                    "The model compiles C++ binaries",
                ],
                "correct": 1,
            },
            {
                "id": "vq2",
                "prompt": "What does the final vector output represent?",
                "options": [
                    "A probability distribution over the next token",
                    "The raw HTML of a webpage",
                    "An operating system thread ID",
                ],
                "correct": 0,
            },
        ],
    },
    {
        "id": "vid-sysdesign-scale",
        "title": "Designing Low-Latency Distributed Systems",
        "speaker": "Martin Kleppmann · GOTO",
        "category": "Tech & AI · Architecture & Trade-offs",
        "format_tag": "Tech & AI",
        "duration_label": "42:10",
        "embed_url": "https://www.youtube-nocookie.com/embed/q0KGYwNbf-0",
        "watch_url": "https://www.youtube.com/watch?v=q0KGYwNbf-0",
        "transcript_excerpt": (
            "Reliable distributed systems make explicit trade-offs between consistency, replication lag, and tail latency. "
            "In architecture interviews, always quantify read-to-write ratios and failure recovery."
        ),
        "vocabulary": [
            {"term": "tail latency", "meaning": "Highest latency percentiles such as p99 experienced by slower requests", "example": "Caching hot keys reduced our p99 tail latency below 15 milliseconds."},
            {"term": "idempotent", "meaning": "An operation that produces the same result even if retried multiple times", "example": "Payment endpoints must be idempotent during network retries."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "Why should candidates quantify read-to-write ratios during system design?",
                "options": [
                    "To pick caching, indexing, and replication strategies grounded in workload reality",
                    "To avoid drawing architecture diagrams",
                    "To double the database size automatically",
                ],
                "correct": 0,
            },
        ],
    },
    {
        "id": "vid-ted-bodylang",
        "title": "Your Body Language May Shape Who You Are",
        "speaker": "Amy Cuddy · TED",
        "category": "TED Talk · Camera Presence & Confidence",
        "format_tag": "TED Talk",
        "duration_label": "21:02",
        "embed_url": "https://www.youtube-nocookie.com/embed/Ks-_Mh1QhMc",
        "watch_url": "https://www.youtube.com/watch?v=Ks-_Mh1QhMc",
        "transcript_excerpt": (
            "Nonverbal posture and eye-level framing shape how confident and composed you appear on video calls. "
            "Open shoulders, calm breathing, and steady gaze signal readiness before your first sentence."
        ),
        "vocabulary": [
            {"term": "composed", "meaning": "Calm, steady, and in control under scrutiny", "example": "Stay composed when an interviewer challenges your design choice."},
            {"term": "nonverbal cues", "meaning": "Posture, eye contact, and facial expressions supporting spoken words", "example": "Consistent camera eye contact strengthens your nonverbal cues."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "How does calm posture affect remote video interviews?",
                "options": [
                    "It reduces visual fidgeting and projects steady executive presence",
                    "It replaces the need for technical knowledge",
                    "It speeds up Wi-Fi latency",
                ],
                "correct": 0,
            },
        ],
    },
    {
        "id": "vid-podcast-huberman",
        "title": "Controlling Stress & Speaking Under Interview Pressure",
        "speaker": "Huberman Lab",
        "category": "Podcast · Calm Voice & Focus",
        "format_tag": "Podcast",
        "duration_label": "Podcast Clip",
        "embed_url": "https://www.youtube-nocookie.com/embed/ntfcfJ28eiU",
        "watch_url": "https://www.youtube.com/watch?v=ntfcfJ28eiU",
        "transcript_excerpt": (
            "A single physiological sigh—two quick inhales through the nose followed by a slow exhale—drops heart rate "
            "rapidly so your voice stays steady when an interviewer asks a tough follow-up."
        ),
        "vocabulary": [
            {"term": "physiological", "meaning": "Relating to how the body naturally regulates nervous system responses", "example": "Controlling breath creates immediate physiological calm."},
            {"term": "steady cadence", "meaning": "Even, measured speaking rhythm without rushed bursts", "example": "Maintaining a steady cadence eliminates panic fillers like 'um'."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "Why does a slow exhale help right before answering a difficult question?",
                "options": [
                    "It slows heart rate so you can think clearly and speak at a measured pace",
                    "It makes you whisper softly",
                    "It forces faster 200+ WPM speech",
                ],
                "correct": 0,
            },
        ],
    },
    {
        "id": "vid-movie-socialnet",
        "title": "Fast Technical Debate & Sharp Phrasing in Film",
        "speaker": "Dialogue Breakdown",
        "category": "Movie Clip · Crisp Argumentation",
        "format_tag": "Movie Clip",
        "duration_label": "Scene Study",
        "embed_url": "https://www.youtube-nocookie.com/embed/lB95KLmpLR4",
        "watch_url": "https://www.youtube.com/watch?v=lB95KLmpLR4",
        "transcript_excerpt": (
            "High-tempo movie scenes demonstrate concise rebuttals: speakers answer the core objection directly "
            "without hedging phrases like 'basically I kind of think'."
        ),
        "vocabulary": [
            {"term": "rebuttal", "meaning": "A direct, clear counter-argument addressing an objection", "example": "Give a crisp rebuttal backed by concrete metrics."},
            {"term": "hedging", "meaning": "Using vague qualifiers like 'kind of' or 'maybe' that weaken authority", "example": "Drop unnecessary hedging phrases when defending your architecture."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "What weakens technical answers in fast-paced interviews?",
                "options": [
                    "Vague hedging words instead of direct, measurable statements",
                    "Defining constraints clearly",
                    "Pausing briefly before answering",
                ],
                "correct": 0,
            },
        ],
    },
    {
        "id": "vid-star-behavioral",
        "title": "Mastering FAANG Behavioral STAR Stories",
        "speaker": "Engineering Career Talk",
        "category": "Communication Talk · Behavioral & HR",
        "format_tag": "Communication Talk",
        "duration_label": "14:35",
        "embed_url": "https://www.youtube-nocookie.com/embed/PJKYqLP6MRE",
        "watch_url": "https://www.youtube.com/watch?v=PJKYqLP6MRE",
        "transcript_excerpt": (
            "Strong STAR answers spend under 20% on Situation and Task, and over 70% on your exact Actions and "
            "quantifiable Result—using 'I' for ownership instead of hiding behind 'we'."
        ),
        "vocabulary": [
            {"term": "quantifiable", "meaning": "Measurable with numbers, percentages, or concrete latency/cost deltas", "example": "Include quantifiable impact such as reducing query cost by 35%."},
            {"term": "ownership", "meaning": "Taking clear personal accountability for technical decisions and trade-offs", "example": "Demonstrate ownership when explaining production incidents."},
        ],
        "questions": [
            {
                "id": "vq1",
                "prompt": "Which part of a STAR story should take the largest share of your answer?",
                "options": [
                    "Background context about company history",
                    "Your specific technical Actions and measurable Result",
                    "Listing teammates' names",
                ],
                "correct": 1,
            },
        ],
    },
]

VOCAL_EXERCISES: List[Dict[str, Any]] = [
    {
        "id": "voc-breath",
        "name": "Diaphragmatic Breathing",
        "category": "Breathing & Support",
        "duration_seconds": 60,
        "instructions": [
            "Sit tall with relaxed shoulders and place one hand on your abdomen.",
            "Inhale gently through your nose for 4 seconds—feel your belly expand, not your chest.",
            "Exhale smoothly on an 'sss' sound for 6–8 seconds without tensing your throat.",
        ],
        "safety_note": "Keep breaths comfortable and unforced; stop immediately if lightheaded.",
    },
    {
        "id": "voc-hum",
        "name": "Resonant Humming",
        "category": "Warm-Up & Resonance",
        "duration_seconds": 45,
        "instructions": [
            "Close your lips softly with teeth slightly apart.",
            "Hum a comfortable 'mmm' at your natural speaking pitch.",
            "Feel gentle vibration around your lips and nose—avoid pushing volume.",
        ],
        "safety_note": "Never strain or force pitch above or below your comfortable speaking range.",
    },
    {
        "id": "voc-trill",
        "name": "Lip Trills",
        "category": "Airflow & Tension Release",
        "duration_seconds": 45,
        "instructions": [
            "Relax your cheeks and blow steady air gently through loosely closed lips ('brrr').",
            "Glide smoothly up and down a small, comfortable pitch range.",
        ],
        "safety_note": "Stay hydrated; keep jaw and neck relaxed throughout.",
    },
    {
        "id": "voc-articulation",
        "name": "Crisp Consonant Articulation",
        "category": "Clarity & Diction",
        "duration_seconds": 60,
        "instructions": [
            "Speak slowly and crisply: 'pa-ta-ka, ba-da-ga, ka-ta-pa' for 3 clean rounds.",
            "Focus on crisp endings for final consonants: 'latency, throughput, distributed, cache, thread'.",
        ],
        "safety_note": "Focus on precision rather than loudness.",
    },
    {
        "id": "voc-twisters",
        "name": "Technical Tongue Twisters",
        "category": "Agility & Transition",
        "duration_seconds": 60,
        "instructions": [
            "Repeat clearly at slow speed, then normal pace: 'Distributed databases deduplicate dense data dynamically.'",
            "Next: 'Six strict C++ structs serialize streams steadily.'",
        ],
        "safety_note": "If you stumble, slow down by 20% and prioritize accuracy over speed.",
    },
    {
        "id": "voc-pace",
        "name": "Controlled Pace & Projection (130 WPM)",
        "category": "Pacing & Confidence",
        "duration_seconds": 90,
        "instructions": [
            "Read your project intro projecting as if speaking to someone 2 meters away—calm, not shouting.",
            "Pause for a full silent beat after every comma or architectural trade-off.",
        ],
        "safety_note": "Rest your voice and drink water between interview mock rounds.",
    },
]


def _to_local_date(dt: datetime) -> date:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone().date()


class Phase8Service:
    def list_videos(self) -> List[VideoResourceOut]:
        daily_idx = date.today().toordinal() % len(CURATED_VIDEOS)
        return [
            VideoResourceOut(
                id=v["id"],
                title=v["title"],
                speaker=v["speaker"],
                category=v["category"],
                format_tag=v.get("format_tag", "Talk"),
                is_daily_pick=(idx == daily_idx),
                duration_label=v["duration_label"],
                embed_url=v["embed_url"],
                watch_url=v["watch_url"],
                transcript_excerpt=v["transcript_excerpt"],
                vocabulary=v["vocabulary"],
                questions=[
                    {"id": q["id"], "prompt": q["prompt"], "options": q["options"]}
                    for q in v["questions"]
                ],
            )
            for idx, v in enumerate(CURATED_VIDEOS)
        ]

    async def submit_video_practice(
        self, db: Session, user: User, payload: VideoPracticeSubmitRequest
    ) -> VideoPracticeResultResponse:
        video = next((v for v in CURATED_VIDEOS if v["id"] == payload.video_id), None)
        if video is None:
            if payload.video_id.startswith("custom-"):
                video = {
                    "id": payload.video_id,
                    "title": "Custom YouTube Practice Clip",
                    "questions": [],
                }
            else:
                raise KeyError("Video resource not found.")

        if video["questions"]:
            correct = sum(
                1
                for q in video["questions"]
                if payload.answers.get(q["id"]) == q["correct"]
            )
            total = max(1, len(video["questions"]))
            comp_score = int(round((correct / total) * 100))
        else:
            comp_score = 100 if len(payload.summary_transcript.split()) >= 15 else 65

        summary_feedback: Dict[str, Any] = {}
        summary_wpm = 0.0
        if payload.summary_transcript.strip():
            pref_provider = user.profile.ai_provider_preference if user.profile else None
            analysis = await analyze_speaking_response(
                prompt_text=f"Summarize key takeaways from '{video['title']}'",
                transcript=payload.summary_transcript,
                duration_seconds=payload.summary_duration_seconds,
                preferred_provider=pref_provider,
            )
            summary_wpm = analysis["wpm"]
            summary_feedback = {
                "word_count": analysis["word_count"],
                "wpm": analysis["wpm"],
                "filler_count": analysis["filler_count"],
                "fluency_score": analysis["fluency_score"],
                "coaching_tips": analysis["coaching_tips"],
                "corrected_answer": analysis["corrected_answer"],
            }

        log = VideoPracticeLog(
            user_id=user.id,
            video_id=video["id"],
            video_title=video["title"],
            comprehension_score=comp_score,
            summary_transcript=payload.summary_transcript.strip(),
            summary_wpm=summary_wpm,
            summary_feedback=summary_feedback,
        )
        db.add(log)
        log_study_minutes(db, user, 6, "video_learning")
        recalculate_profile_scores(db, user)
        db.commit()
        db.refresh(log)

        return VideoPracticeResultResponse(
            id=log.id,
            video_id=log.video_id,
            comprehension_score=log.comprehension_score,
            summary_wpm=log.summary_wpm,
            summary_feedback=log.summary_feedback,
            created_at=log.created_at,
        )

    def list_vocal_exercises(self) -> List[VocalExerciseItem]:
        return [VocalExerciseItem(**ex) for ex in VOCAL_EXERCISES]

    def log_vocal_exercise(
        self, db: Session, user: User, payload: VocalLogRequest
    ) -> VocalLogOut:
        # Intentionally kept strictly separate from StudyLog & English/Interview scores
        entry = VocalExerciseLog(
            user_id=user.id,
            exercise_id=payload.exercise_id,
            exercise_name=payload.exercise_name,
            duration_seconds=payload.duration_seconds,
            notes=payload.notes.strip(),
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
        return VocalLogOut(
            id=entry.id,
            exercise_id=entry.exercise_id,
            exercise_name=entry.exercise_name,
            duration_seconds=entry.duration_seconds,
            notes=entry.notes,
            created_at=entry.created_at,
        )

    def list_vocal_logs(self, db: Session, user: User) -> List[VocalLogOut]:
        rows = list(
            db.scalars(
                select(VocalExerciseLog)
                .where(VocalExerciseLog.user_id == user.id)
                .order_by(VocalExerciseLog.created_at.desc())
                .limit(15)
            )
        )
        return [
            VocalLogOut(
                id=r.id,
                exercise_id=r.exercise_id,
                exercise_name=r.exercise_name,
                duration_seconds=r.duration_seconds,
                notes=r.notes,
                created_at=r.created_at,
            )
            for r in rows
        ]

    def get_analytics_overview(
        self, db: Session, user: User, period: AnalyticsPeriod = "weekly"
    ) -> AnalyticsOverviewResponse:
        days = 1 if period == "daily" else (7 if period == "weekly" else 30)
        since_date = date.today() - timedelta(days=days - 1)
        since_dt = datetime.now(timezone.utc) - timedelta(days=days)

        logs = list(
            db.scalars(
                select(StudyLog).where(
                    StudyLog.user_id == user.id,
                    StudyLog.log_date >= since_date,
                )
            )
        )
        speaking_sessions = list(
            db.scalars(
                select(SpeakingSession).where(
                    SpeakingSession.user_id == user.id,
                    SpeakingSession.created_at >= since_dt,
                )
            )
        )
        interviews = list(
            db.scalars(
                select(InterviewSession).where(
                    InterviewSession.user_id == user.id,
                    InterviewSession.status == "completed",
                    InterviewSession.created_at >= since_dt,
                )
            )
        )
        quizzes = list(
            db.scalars(
                select(QuizAttempt).where(
                    QuizAttempt.user_id == user.id,
                    QuizAttempt.created_at >= since_dt,
                )
            )
        )
        readings = list(
            db.scalars(
                select(ReadingSession).where(
                    ReadingSession.user_id == user.id,
                    ReadingSession.created_at >= since_dt,
                )
            )
        )
        completed_tasks = list(
            db.scalars(
                select(DailyTaskItem).where(
                    DailyTaskItem.user_id == user.id,
                    DailyTaskItem.completed.is_(True),
                )
            )
        )
        skills = list(
            db.scalars(select(SkillScoreRecord).where(SkillScoreRecord.user_id == user.id))
        )

        total_speaking_min = round(
            sum(s.duration_seconds for s in speaking_sessions) / 60.0, 1
        )

        # Build chronological buckets
        buckets: Dict[date, Dict[str, Any]] = {}
        for offset in range(days - 1, -1, -1):
            d = date.today() - timedelta(days=offset)
            buckets[d] = {
                "minutes": 0,
                "fluencies": [],
                "interviews": [],
                "hesitations": 0,
            }

        for lg in logs:
            if lg.log_date in buckets:
                buckets[lg.log_date]["minutes"] += lg.minutes
        for sp in speaking_sessions:
            d = _to_local_date(sp.created_at)
            if d in buckets:
                buckets[d]["fluencies"].append(sp.fluency_score)
                buckets[d]["hesitations"] += sp.hesitation_events
        for iv in interviews:
            d = _to_local_date(iv.created_at)
            if d in buckets and iv.overall_score is not None:
                buckets[d]["interviews"].append(iv.overall_score)

        trend: List[TrendPoint] = []
        for d, vals in buckets.items():
            label = d.strftime("%b %d") if days > 7 else d.strftime("%a")
            avg_fl = (
                int(round(sum(vals["fluencies"]) / len(vals["fluencies"])))
                if vals["fluencies"]
                else None
            )
            avg_iv = (
                int(round(sum(vals["interviews"]) / len(vals["interviews"])))
                if vals["interviews"]
                else None
            )
            trend.append(
                TrendPoint(
                    label=label,
                    minutes=vals["minutes"],
                    fluency_score=avg_fl,
                    interview_score=avg_iv,
                    hesitation_events=vals["hesitations"],
                )
            )

        today = date.today()
        today_speaking = [s for s in speaking_sessions if _to_local_date(s.created_at) == today]
        today_summary = {
            "speaking_sessions_today": len(today_speaking),
            "words_spoken_today": sum(s.word_count for s in today_speaking),
            "hesitation_events_today": sum(s.hesitation_events for s in today_speaking),
            "filler_count_today": sum(s.filler_count for s in today_speaking),
            "avg_wpm_today": round(
                sum(s.wpm for s in today_speaking) / len(today_speaking), 1
            )
            if today_speaking
            else 0.0,
            "avg_fluency_today": int(
                round(sum(s.fluency_score for s in today_speaking) / len(today_speaking))
            )
            if today_speaking
            else None,
            "word_selection_notes_today": sum(
                len(s.word_selection_feedback or []) for s in today_speaking
            ),
        }

        profile = user.profile
        return AnalyticsOverviewResponse(
            period=period,
            general_english_score=profile.general_english_score if profile else None,
            interview_readiness_score=profile.interview_readiness_score if profile else None,
            cefr_level=profile.current_cefr_level if profile else "Unassessed",
            total_speaking_minutes=total_speaking_min,
            completed_tasks_count=len(completed_tasks),
            today_summary=today_summary,
            sessions_count={
                "speaking": len(speaking_sessions),
                "reading": len(readings),
                "quizzes": len(quizzes),
                "interviews": len(interviews),
            },
            skill_breakdown=[
                {
                    "skill": s.skill_key.title(),
                    "score": s.score,
                    "confidence": s.confidence_label,
                    "note": s.note,
                }
                for s in skills
            ],
            trend=trend,
        )

    def search_mistakes(
        self,
        db: Session,
        user: User,
        query: Optional[str] = None,
        category: Optional[str] = None,
    ) -> List[MistakeItemOut]:
        stmt = select(MistakeLog).where(MistakeLog.user_id == user.id)
        if category and category != "all":
            stmt = stmt.where(MistakeLog.category == category)
        rows = list(
            db.scalars(
                stmt.order_by(MistakeLog.mastered.asc(), MistakeLog.repeat_count.desc(), MistakeLog.last_seen_at.desc())
            )
        )
        if query and query.strip():
            q = query.strip().lower()
            rows = [
                r
                for r in rows
                if q in r.original_text.lower()
                or q in r.corrected_text.lower()
                or q in r.explanation.lower()
                or q in r.prompt_context.lower()
            ]
        return [
            MistakeItemOut(
                id=r.id,
                source_module=r.source_module,
                category=r.category,
                prompt_context=r.prompt_context,
                original_text=r.original_text,
                corrected_text=r.corrected_text,
                explanation=r.explanation,
                repeat_count=r.repeat_count,
                mastered=r.mastered,
                next_review_at=r.next_review_at,
                last_seen_at=r.last_seen_at,
            )
            for r in rows
        ]

    def toggle_mistake_mastered(
        self, db: Session, user: User, mistake_id: int
    ) -> MistakeItemOut:
        row = db.scalar(
            select(MistakeLog).where(
                MistakeLog.id == mistake_id, MistakeLog.user_id == user.id
            )
        )
        if row is None:
            raise KeyError("Mistake record not found.")
        row.mastered = not row.mastered
        db.commit()
        db.refresh(row)
        return MistakeItemOut(
            id=row.id,
            source_module=row.source_module,
            category=row.category,
            prompt_context=row.prompt_context,
            original_text=row.original_text,
            corrected_text=row.corrected_text,
            explanation=row.explanation,
            repeat_count=row.repeat_count,
            mastered=row.mastered,
            next_review_at=row.next_review_at,
            last_seen_at=row.last_seen_at,
        )


phase8_service = Phase8Service()

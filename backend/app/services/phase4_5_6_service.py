"""Services for Phase 4 (Speaking Studio), Phase 5 (AI Conversation), and Phase 6 (Interview Studio & Evaluation)."""

from datetime import datetime, timezone
import random
from typing import Any, Dict, List, Optional
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.learning import (
    ConversationSession,
    ConversationTurn,
    InterviewAnswer,
    InterviewSession,
    SpeakingSession,
)
from app.models.user import User
from app.schemas.phase4_5_6 import (
    ConversationMessageRequest,
    ConversationMessageResponse,
    ConversationSessionOut,
    ConversationStartRequest,
    ConversationTurnOut,
    InterviewAnswerOut,
    InterviewAnswerRequest,
    InterviewAnswerResponse,
    InterviewSessionDetail,
    InterviewStartRequest,
    InterviewStartResponse,
    SpeakingChallengeResponse,
    SpeakingSessionResponse,
    SpeakingSubmitRequest,
)
from app.services.ai_provider import ProviderUnavailableError, get_ai_provider
from app.services.learning_utils import (
    log_study_minutes,
    recalculate_profile_scores,
    record_mistake,
    upsert_skill_score,
)
from app.services.speech_analyzer import (
    analyze_speaking_response,
    compute_measured_speech_metrics,
    detect_rule_grammar_issues,
)

SPEAKING_CHALLENGES = [
    {
        "title": "Explain a C++ vs. Python Trade-off",
        "category": "Technical Communication",
        "prompt_text": "When would you write a component in C++ instead of Python in an AI/ML product, and how would you explain that trade-off to a non-technical stakeholder?",
        "target_duration_seconds": 60,
        "hints": ["Start with the core reason", "Give one concrete latency or memory example", "Summarize business impact"],
    },
    {
        "title": "Walk Through a Real Bug You Fixed",
        "category": "Engineering Storytelling",
        "prompt_text": "Describe a tricky bug you encountered in DSA, DBMS, or a personal project. Explain the symptom, root cause, and what you changed to prevent it.",
        "target_duration_seconds": 75,
        "hints": ["Use past tense consistently", "State the measurable fix", "Keep transitions crisp"],
    },
    {
        "title": "Summarize Generative AI Hallucination Mitigation",
        "category": "AI / ML Clarity",
        "prompt_text": "Explain how Retrieval-Augmented Generation (RAG) and structured evaluation help make LLM applications reliable in production.",
        "target_duration_seconds": 60,
        "hints": ["Define RAG in one sentence", "Mention retrieval quality vs. generation", "Avoid filler words while pausing"],
    },
    {
        "title": "Everyday Standup Update",
        "category": "Workplace Fluency",
        "prompt_text": "Give a clear 45-second daily standup update: what you finished yesterday, what you are building today, and one blocker you need help with.",
        "target_duration_seconds": 45,
        "hints": ["Keep sentences short and active", "State your blocker directly", "End with a clear ask"],
    },
]

CONVERSATION_OPENERS = {
    "everyday": {
        "default_topic": "Planning a productive weekend while learning new skills",
        "opener": "Hey! How has your week been going so far? Are you working on anything interesting outside of your usual routine?",
    },
    "social": {
        "default_topic": "Networking at a tech meetup",
        "opener": "Hi there! I noticed you work around software and AI—what kind of projects have been keeping you excited lately?",
    },
    "professional": {
        "default_topic": "Discussing a delayed API release in a team sync",
        "opener": "Thanks for hopping on a quick sync. I saw the note about our backend latency spike—what is your assessment of the root cause so far?",
    },
    "opinion": {
        "default_topic": "Will AI coding assistants replace junior engineers or reshape the role?",
        "opener": "People have strong views on AI coding assistants right now. In your experience, do they accelerate deep engineering learning or create hidden skill gaps?",
    },
}


class Phase456Service:
    # ---------------- PHASE 4: SPEAKING STUDIO ----------------
    async def get_speaking_challenge(
        self, db: Session, user: User
    ) -> SpeakingChallengeResponse:
        recent_titles = {
            row
            for row in db.scalars(
                select(SpeakingSession.prompt_title)
                .where(SpeakingSession.user_id == user.id)
                .order_by(SpeakingSession.created_at.desc())
                .limit(3)
            )
        }
        pref_provider = user.profile.ai_provider_preference if user.profile else None
        cefr = user.profile.current_cefr_level if user.profile else "B1"
        topics = (
            user.profile.technical_topics
            if user.profile and user.profile.technical_topics
            else ["C++", "DSA", "Python", "Machine Learning", "Generative AI"]
        )

        try:
            provider = get_ai_provider(preferred=pref_provider)
            ai_data = await provider.generate_json(
                system_prompt="You design practical English speaking challenges for CS/AI-ML engineers.",
                prompt=(
                    f"Learner CEFR: {cefr}. Topics: {', '.join(topics[:5])}. "
                    f"Avoid repeating: {', '.join(recent_titles) if recent_titles else 'none'}.\n"
                    "Return JSON with keys: title, category, prompt_text, target_duration_seconds (int 45-90), hints (list of 3 strings)."
                ),
            )
            if ai_data.get("prompt_text"):
                return SpeakingChallengeResponse(
                    title=str(ai_data.get("title") or "Daily Speaking Challenge"),
                    category=str(ai_data.get("category") or "Technical Communication"),
                    prompt_text=str(ai_data["prompt_text"]),
                    target_duration_seconds=int(ai_data.get("target_duration_seconds") or 60),
                    hints=[str(h) for h in ai_data.get("hints", [])[:3]],
                    source=provider.name,
                )
        except (ProviderUnavailableError, Exception):
            pass

        candidates = [c for c in SPEAKING_CHALLENGES if c["title"] not in recent_titles]
        chosen = random.choice(candidates or SPEAKING_CHALLENGES)
        return SpeakingChallengeResponse(**chosen, source="curated-dynamic-bank")

    async def submit_speaking_session(
        self, db: Session, user: User, payload: SpeakingSubmitRequest
    ) -> SpeakingSessionResponse:
        pref_provider = user.profile.ai_provider_preference if user.profile else None
        analysis = await analyze_speaking_response(
            prompt_text=payload.prompt_text,
            transcript=payload.transcript,
            duration_seconds=payload.duration_seconds,
            hesitation_events=payload.hesitation_events,
            pause_duration_seconds=payload.pause_duration_seconds,
            preferred_provider=pref_provider,
        )

        session = SpeakingSession(
            user_id=user.id,
            prompt_title=payload.prompt_title,
            prompt_text=payload.prompt_text,
            category=payload.category,
            transcript=payload.transcript.strip(),
            duration_seconds=analysis["duration_seconds"],
            word_count=analysis["word_count"],
            wpm=analysis["wpm"],
            filler_count=analysis["filler_count"],
            filler_breakdown=analysis["filler_breakdown"],
            hesitation_events=analysis["hesitation_events"],
            pause_duration_seconds=analysis["pause_duration_seconds"],
            vocabulary_diversity=analysis["vocabulary_diversity"],
            grammar_feedback=analysis["grammar_feedback"],
            word_selection_feedback=analysis["word_selection_feedback"],
            stronger_alternatives=analysis["stronger_alternatives"],
            fluency_score=analysis["fluency_score"],
        )
        db.add(session)

        for issue in analysis["grammar_feedback"][:3]:
            record_mistake(
                db=db,
                user_id=user.id,
                source_module="speaking",
                category="grammar",
                prompt_context=payload.prompt_title,
                original_text=issue["original"],
                corrected_text=issue["correction"],
                explanation=issue.get("explanation", ""),
            )
        for ws in analysis["word_selection_feedback"][:2]:
            record_mistake(
                db=db,
                user_id=user.id,
                source_module="speaking",
                category="vocabulary",
                prompt_context=payload.prompt_title,
                original_text=ws["weak_phrase"],
                corrected_text=ws["suggested_words"],
                explanation=ws.get("reason", ""),
            )

        upsert_skill_score(
            db,
            user.id,
            "fluency",
            analysis["fluency_score"],
            "measured",
            f"{analysis['wpm']} WPM · {analysis['filler_count']} fillers",
        )
        vocab_score = min(95, max(45, int(round(analysis["vocabulary_diversity"] * 120))))
        upsert_skill_score(
            db,
            user.id,
            "vocabulary",
            vocab_score,
            "estimate",
            f"Type-token ratio {analysis['vocabulary_diversity']}",
        )
        log_study_minutes(
            db, user, max(2, int(round(payload.duration_seconds / 60.0)) + 2), "speaking"
        )
        recalculate_profile_scores(db, user)
        db.commit()
        db.refresh(session)

        return SpeakingSessionResponse(
            id=session.id,
            prompt_title=session.prompt_title,
            category=session.category,
            transcript=session.transcript,
            duration_seconds=session.duration_seconds,
            word_count=session.word_count,
            wpm=session.wpm,
            filler_count=session.filler_count,
            filler_breakdown=session.filler_breakdown,
            hesitation_events=session.hesitation_events,
            pause_duration_seconds=session.pause_duration_seconds,
            vocabulary_diversity=session.vocabulary_diversity,
            fluency_score=session.fluency_score,
            corrected_answer=analysis["corrected_answer"],
            grammar_feedback=session.grammar_feedback,
            word_selection_feedback=session.word_selection_feedback,
            stronger_alternatives=session.stronger_alternatives,
            coaching_tips=analysis["coaching_tips"],
            created_at=session.created_at,
        )

    def list_speaking_history(
        self, db: Session, user: User, limit: int = 10
    ) -> List[SpeakingSessionResponse]:
        rows = list(
            db.scalars(
                select(SpeakingSession)
                .where(SpeakingSession.user_id == user.id)
                .order_by(SpeakingSession.created_at.desc())
                .limit(limit)
            )
        )
        return [
            SpeakingSessionResponse(
                id=r.id,
                prompt_title=r.prompt_title,
                category=r.category,
                transcript=r.transcript,
                duration_seconds=r.duration_seconds,
                word_count=r.word_count,
                wpm=r.wpm,
                filler_count=r.filler_count,
                filler_breakdown=r.filler_breakdown,
                hesitation_events=r.hesitation_events,
                pause_duration_seconds=r.pause_duration_seconds,
                vocabulary_diversity=r.vocabulary_diversity,
                fluency_score=r.fluency_score,
                corrected_answer=r.transcript,
                grammar_feedback=r.grammar_feedback,
                word_selection_feedback=r.word_selection_feedback or [],
                stronger_alternatives=r.stronger_alternatives,
                coaching_tips=[],
                created_at=r.created_at,
            )
            for r in rows
        ]

    # ---------------- PHASE 5: AI CONVERSATION ----------------
    async def start_conversation(
        self, db: Session, user: User, payload: ConversationStartRequest
    ) -> ConversationSessionOut:
        preset = CONVERSATION_OPENERS[payload.scenario_type]
        topic = payload.topic.strip() or preset["default_topic"]
        opener = preset["opener"]

        pref_provider = user.profile.ai_provider_preference if user.profile else None
        cefr = user.profile.current_cefr_level if user.profile else "B1"
        try:
            provider = get_ai_provider(preferred=pref_provider)
            generated = await provider.generate_text(
                system_prompt=(
                    "You are a friendly, natural international English conversation partner. "
                    f"Adapt your vocabulary and sentence complexity to CEFR level {cefr if cefr != 'Unassessed' else 'B1'}. "
                    "Do NOT correct mistakes during the conversation; keep dialogue natural and ask one engaging question."
                ),
                prompt=f"Start a {payload.scenario_type} conversation about '{topic}' in 2 concise sentences.",
            )
            if generated:
                opener = generated
        except (ProviderUnavailableError, Exception):
            pass

        session_id = f"conv-{uuid.uuid4().hex[:10]}"
        session = ConversationSession(
            id=session_id,
            user_id=user.id,
            scenario_type=payload.scenario_type,
            topic=topic,
            status="active",
            turn_count=1,
        )
        db.add(session)
        db.flush()

        first_turn = ConversationTurn(
            session_id=session.id,
            role="assistant",
            content=opener,
        )
        db.add(first_turn)
        db.commit()
        db.refresh(session)
        db.refresh(first_turn)

        return ConversationSessionOut(
            id=session.id,
            scenario_type=session.scenario_type,
            topic=session.topic,
            status=session.status,
            turn_count=session.turn_count,
            turns=[
                ConversationTurnOut(
                    id=first_turn.id,
                    role=first_turn.role,
                    content=first_turn.content,
                    created_at=first_turn.created_at,
                )
            ],
            created_at=session.created_at,
        )

    async def send_conversation_message(
        self,
        db: Session,
        user: User,
        session_id: str,
        payload: ConversationMessageRequest,
    ) -> ConversationMessageResponse:
        session = db.scalar(
            select(ConversationSession).where(
                ConversationSession.id == session_id,
                ConversationSession.user_id == user.id,
            )
        )
        if session is None:
            raise KeyError("Conversation session not found.")
        if session.status != "active":
            raise ValueError("This conversation has already ended.")

        prior_turns = list(
            db.scalars(
                select(ConversationTurn)
                .where(ConversationTurn.session_id == session.id)
                .order_by(ConversationTurn.id.asc())
            )
        )

        user_turn = ConversationTurn(
            session_id=session.id,
            role="user",
            content=payload.message.strip(),
        )
        db.add(user_turn)
        db.flush()

        reply_text = self._fallback_conversation_reply(
            scenario_type=session.scenario_type,
            topic=session.topic,
            user_message=payload.message,
            turn_number=len(prior_turns) + 1,
        )

        pref_provider = user.profile.ai_provider_preference if user.profile else None
        cefr = user.profile.current_cefr_level if user.profile else "B1"
        try:
            provider = get_ai_provider(preferred=pref_provider)
            history_text = "\n".join(
                f"{t.role.upper()}: {t.content}" for t in prior_turns[-8:]
            )
            generated = await provider.generate_text(
                system_prompt=(
                    "You are FluencyOS Conversation Partner. Speak natural international English. "
                    f"Match your phrasing complexity to CEFR {cefr if cefr != 'Unassessed' else 'B1'} (from simple clear phrases at A1/A2 up to nuanced executive reasoning at C1/C2). "
                    "Never interrupt with grammar corrections mid-chat—save feedback for after the session. "
                    "Respond in 2-3 natural sentences and end with a thoughtful follow-up question."
                ),
                prompt=(
                    f"Scenario: {session.scenario_type} | Topic: {session.topic}\n"
                    f"Recent dialogue:\n{history_text}\nUSER: {payload.message.strip()}"
                ),
            )
            if generated:
                reply_text = generated
        except (ProviderUnavailableError, Exception):
            pass

        assistant_turn = ConversationTurn(
            session_id=session.id,
            role="assistant",
            content=reply_text,
        )
        db.add(assistant_turn)
        session.turn_count = len(prior_turns) + 2
        db.commit()
        db.refresh(user_turn)
        db.refresh(assistant_turn)

        return ConversationMessageResponse(
            session_id=session.id,
            user_turn=ConversationTurnOut(
                id=user_turn.id,
                role=user_turn.role,
                content=user_turn.content,
                created_at=user_turn.created_at,
            ),
            assistant_turn=ConversationTurnOut(
                id=assistant_turn.id,
                role=assistant_turn.role,
                content=assistant_turn.content,
                created_at=assistant_turn.created_at,
            ),
            turn_count=session.turn_count,
        )

    async def end_conversation(
        self, db: Session, user: User, session_id: str
    ) -> ConversationSessionOut:
        session = db.scalar(
            select(ConversationSession).where(
                ConversationSession.id == session_id,
                ConversationSession.user_id == user.id,
            )
        )
        if session is None:
            raise KeyError("Conversation session not found.")

        turns = list(
            db.scalars(
                select(ConversationTurn)
                .where(ConversationTurn.session_id == session.id)
                .order_by(ConversationTurn.id.asc())
            )
        )
        user_messages = [t.content for t in turns if t.role == "user"]
        combined = " ".join(user_messages)
        measured = compute_measured_speech_metrics(
            combined, duration_seconds=max(10.0, len(user_messages) * 20.0)
        )
        rule_issues = detect_rule_grammar_issues(combined)

        report: Dict[str, Any] = {
            "user_turns": len(user_messages),
            "total_words": measured["word_count"],
            "filler_count": measured["filler_count"],
            "filler_breakdown": measured["filler_breakdown"],
            "grammar_corrections": rule_issues,
            "vocabulary_upgrades": [
                "Use clear signposting ('The main reason is...', 'From a trade-off perspective...')."
            ],
            "overall_summary": (
                f"Completed {len(user_messages)} user turns ({measured['word_count']} words). "
                + (
                    f"Detected {len(rule_issues)} grammar patterns to review."
                    if rule_issues
                    else "Clean phrasing with no obvious rule-based grammar errors."
                )
            ),
        }

        pref_provider = user.profile.ai_provider_preference if user.profile else None
        if combined.strip():
            try:
                provider = get_ai_provider(preferred=pref_provider)
                ai_report = await provider.generate_json(
                    system_prompt="Provide post-conversation English coaching feedback.",
                    prompt=(
                        f"Scenario: {session.scenario_type} | Topic: {session.topic}\n"
                        f"Learner messages:\n" + "\n".join(f"- {m}" for m in user_messages) + "\n\n"
                        "Return JSON with keys: grammar_corrections (list of {original, correction, explanation}), "
                        "vocabulary_upgrades (list of 2-3 strings), overall_summary (string)."
                    ),
                )
                if isinstance(ai_report.get("grammar_corrections"), list):
                    report["grammar_corrections"] = (
                        rule_issues + ai_report["grammar_corrections"]
                    )[:5]
                if isinstance(ai_report.get("vocabulary_upgrades"), list):
                    report["vocabulary_upgrades"] = [
                        str(x) for x in ai_report["vocabulary_upgrades"][:3] if x
                    ]
                if ai_report.get("overall_summary"):
                    report["overall_summary"] = str(ai_report["overall_summary"])
            except (ProviderUnavailableError, Exception):
                pass

        for issue in report["grammar_corrections"][:3]:
            if isinstance(issue, dict) and issue.get("original") and issue.get("correction"):
                record_mistake(
                    db=db,
                    user_id=user.id,
                    source_module="conversation",
                    category="grammar",
                    prompt_context=session.topic,
                    original_text=str(issue["original"]),
                    corrected_text=str(issue["correction"]),
                    explanation=str(issue.get("explanation", "")),
                )

        session.status = "completed"
        session.feedback_report = report
        session.ended_at = datetime.now(timezone.utc)
        log_study_minutes(db, user, max(3, len(user_messages) * 2), "conversation")
        recalculate_profile_scores(db, user)
        db.commit()
        db.refresh(session)

        return ConversationSessionOut(
            id=session.id,
            scenario_type=session.scenario_type,
            topic=session.topic,
            status=session.status,
            turn_count=session.turn_count,
            turns=[
                ConversationTurnOut(
                    id=t.id, role=t.role, content=t.content, created_at=t.created_at
                )
                for t in turns
            ],
            feedback_report=session.feedback_report,
            created_at=session.created_at,
            ended_at=session.ended_at,
        )

    def list_conversations(
        self, db: Session, user: User, limit: int = 8
    ) -> List[ConversationSessionOut]:
        sessions = list(
            db.scalars(
                select(ConversationSession)
                .where(ConversationSession.user_id == user.id)
                .order_by(ConversationSession.created_at.desc())
                .limit(limit)
            )
        )
        return [
            ConversationSessionOut(
                id=s.id,
                scenario_type=s.scenario_type,
                topic=s.topic,
                status=s.status,
                turn_count=s.turn_count,
                turns=[],
                feedback_report=s.feedback_report,
                created_at=s.created_at,
                ended_at=s.ended_at,
            )
            for s in sessions
        ]

    @staticmethod
    def _fallback_conversation_reply(
        scenario_type: str, topic: str, user_message: str, turn_number: int
    ) -> str:
        word_count = len(user_message.split())
        if word_count < 10:
            return (
                f"Got it—could you expand on that a bit more? What specific example from '{topic}' stands out to you?"
            )
        if scenario_type == "professional":
            return (
                "That makes sense from an engineering workflow standpoint. "
                "How would you prioritize that trade-off if you only had two days before release?"
            )
        if scenario_type == "opinion":
            return (
                "Interesting perspective—I can see why you view it that way. "
                "What would you say to someone who argues the exact opposite?"
            )
        if turn_number >= 5:
            return (
                "We've covered some great ground here! To wrap up, what is your single biggest takeaway on this topic?"
            )
        return (
            "That's a really relatable point. How has your approach to this changed over the past year?"
        )

    # ---------------- PHASE 6: INTERVIEW STUDIO & EVALUATION ----------------
    async def start_interview(
        self, db: Session, user: User, payload: InterviewStartRequest
    ) -> InterviewStartResponse:
        topics = payload.focus_topics or (
            user.profile.technical_topics[:6]
            if user.profile and user.profile.technical_topics
            else ["C++", "DSA", "OOP", "Python", "Machine Learning", "Generative AI"]
        )

        first_question = self._default_interview_question(
            interview_type=payload.interview_type,
            topics=topics,
            question_index=1,
            jd=payload.job_description,
        )

        pref_provider = user.profile.ai_provider_preference if user.profile else None
        try:
            provider = get_ai_provider(preferred=pref_provider)
            generated = await provider.generate_text(
                system_prompt=(
                    "You are a sharp technical/HR interviewer for a Software / AI-ML role. "
                    "Ask Question 1 concisely in natural international English."
                ),
                prompt=(
                    f"Interview Mode: {payload.interview_type}\n"
                    f"Topics: {', '.join(topics)}\n"
                    f"Job Description: {payload.job_description[:800] or 'Standard SWE / AI-ML Engineer'}\n"
                    "Ask a realistic opening question (1-2 sentences)."
                ),
            )
            if generated:
                first_question = generated
        except (ProviderUnavailableError, Exception):
            pass

        session_id = f"iv-{uuid.uuid4().hex[:10]}"
        session = InterviewSession(
            id=session_id,
            user_id=user.id,
            title=payload.title.strip(),
            interview_type=payload.interview_type,
            job_description=payload.job_description.strip(),
            focus_topics=topics,
            status="active",
        )
        db.add(session)
        db.commit()

        return InterviewStartResponse(
            session_id=session.id,
            title=session.title,
            interview_type=session.interview_type,
            focus_topics=session.focus_topics,
            current_question_index=1,
            question_text=first_question,
            is_follow_up=False,
            interaction_notice=(
                "Webcam preview & local recording + turn-based voice interaction active. "
                "(Turn-based AI interviewer with spoken TTS; WebRTC-ready architecture without claiming live full-duplex video analysis.)"
            ),
        )

    async def submit_interview_answer(
        self,
        db: Session,
        user: User,
        session_id: str,
        payload: InterviewAnswerRequest,
    ) -> InterviewAnswerResponse:
        session = db.scalar(
            select(InterviewSession).where(
                InterviewSession.id == session_id,
                InterviewSession.user_id == user.id,
            )
        )
        if session is None:
            raise KeyError("Interview session not found.")

        pref_provider = user.profile.ai_provider_preference if user.profile else None
        ev = await self._evaluate_interview_turn_strict(
            session=session,
            question_text=payload.question_text,
            transcript=payload.transcript,
            duration_seconds=payload.duration_seconds,
            hesitation_events=payload.hesitation_events,
            pause_duration_seconds=payload.pause_duration_seconds,
            preferred_provider=pref_provider,
        )
        speech_eval = ev["speech_eval"]
        wc = speech_eval["word_count"]
        metrics_json = ev["metrics_json"]
        stronger_alt = ev["what_to_speak"]
        improvements = ev["improvements"]
        has_reasoning_markers = metrics_json["estimates"]["technical_correctness"] >= 60

        # Decide dynamic follow-up if answer is vague/short and not already a follow-up
        needs_challenge = (not payload.is_follow_up) and (wc < 35 or not has_reasoning_markers)
        next_question_text: Optional[str] = None
        next_idx: Optional[int] = None
        next_is_follow_up = False
        challenge_reason: Optional[str] = None
        has_next = False

        existing_count = len(
            list(
                db.scalars(
                    select(InterviewAnswer).where(InterviewAnswer.session_id == session.id)
                )
            )
        )

        if existing_count < 4:
            has_next = True
            next_idx = payload.question_index + 1
            if needs_challenge:
                next_is_follow_up = True
                challenge_reason = (
                    "Answer was brief or lacked concrete trade-offs/metrics; asking probing follow-up."
                )
                next_question_text = (
                    "That sounds high-level—can you get more specific? What exact constraint, complexity bound, or failure case did you have to handle?"
                )
            else:
                next_question_text = self._default_interview_question(
                    interview_type=session.interview_type,
                    topics=session.focus_topics,
                    question_index=next_idx,
                    jd=session.job_description,
                )

            try:
                provider = get_ai_provider(preferred=pref_provider)
                ai_iv = await provider.generate_json(
                    system_prompt=(
                        "You are an adaptive technical/HR interviewer. Evaluate the candidate's answer honestly "
                        "and either challenge vague points with a follow-up OR ask the next topic question."
                    ),
                    prompt=(
                        f"Mode: {session.interview_type} | Topics: {', '.join(session.focus_topics)}\n"
                        f"JD: {session.job_description[:500]}\n"
                        f"Question: {payload.question_text}\n"
                        f"Candidate Transcript: {payload.transcript}\n\n"
                        "Return JSON: {technical_estimate: int 0-100, relevance_estimate: int 0-100, "
                        "stronger_alternative: string, improvements: list[str], "
                        "follow_up_needed: bool, next_question: string}"
                    ),
                )
                if isinstance(ai_iv.get("technical_estimate"), int):
                    metrics_json["estimates"]["technical_correctness"] = max(
                        0, min(100, ai_iv["technical_estimate"])
                    )
                if isinstance(ai_iv.get("relevance_estimate"), int):
                    metrics_json["estimates"]["relevance"] = max(
                        0, min(100, ai_iv["relevance_estimate"])
                    )
                if ai_iv.get("stronger_alternative"):
                    stronger_alt = str(ai_iv["stronger_alternative"])
                if isinstance(ai_iv.get("improvements"), list) and ai_iv["improvements"]:
                    improvements = [str(i) for i in ai_iv["improvements"][:3]]
                if ai_iv.get("next_question"):
                    next_question_text = str(ai_iv["next_question"])
                    next_is_follow_up = bool(ai_iv.get("follow_up_needed", next_is_follow_up))
            except (ProviderUnavailableError, Exception):
                pass

        ans = InterviewAnswer(
            session_id=session.id,
            question_index=payload.question_index,
            question_text=payload.question_text,
            is_follow_up=payload.is_follow_up,
            transcript=payload.transcript.strip(),
            duration_seconds=speech_eval["duration_seconds"],
            word_count=wc,
            wpm=speech_eval["wpm"],
            hesitation_events=speech_eval["hesitation_events"],
            pause_duration_seconds=speech_eval["pause_duration_seconds"],
            filler_words=speech_eval["filler_breakdown"],
            metrics_json=metrics_json,
            corrected_answer=speech_eval["corrected_answer"],
            stronger_alternative=stronger_alt,
            mistakes=speech_eval["grammar_feedback"],
            improvements=improvements,
        )
        db.add(ans)

        for issue in speech_eval["grammar_feedback"][:2]:
            record_mistake(
                db=db,
                user_id=user.id,
                source_module="interview",
                category="grammar",
                prompt_context=payload.question_text[:140],
                original_text=issue["original"],
                corrected_text=issue["correction"],
                explanation=issue.get("explanation", ""),
            )

        db.commit()
        db.refresh(ans)

        return InterviewAnswerResponse(
            evaluation=self._to_answer_out(ans),
            has_next_question=has_next,
            next_question_index=next_idx,
            next_question_text=next_question_text,
            next_is_follow_up=next_is_follow_up,
            challenge_reason=challenge_reason,
        )

    async def _evaluate_interview_turn_strict(
        self,
        *,
        session: InterviewSession,
        question_text: str,
        transcript: str,
        duration_seconds: float,
        hesitation_events: int = 0,
        pause_duration_seconds: float = 0.0,
        timestamp_label: str = "",
        stuck_moments: Optional[List[Dict[str, Any]]] = None,
        preferred_provider: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Strict FAANG-bar evaluation combining measured speech data with honest AI rubric grading."""
        speech_eval = await analyze_speaking_response(
            prompt_text=question_text,
            transcript=transcript,
            duration_seconds=duration_seconds,
            hesitation_events=hesitation_events,
            pause_duration_seconds=pause_duration_seconds,
            preferred_provider=preferred_provider,
            technical_context=f"{session.interview_type} interview ({', '.join(session.focus_topics)})",
        )

        wc = speech_eval["word_count"]
        lowered = transcript.lower()
        gives_up = any(
            phrase in lowered
            for phrase in ["don't know", "do not know", "no idea", "not sure", "i forgot", "can't remember", "skip"]
        )
        reasoning_hits = sum(
            1
            for kw in [
                "because",
                "trade-off",
                "tradeoff",
                "complexity",
                "latency",
                "memory",
                "cache",
                "throughput",
                "index",
                "bottleneck",
                "edge case",
                "o(",
                "percent",
                "%",
                "ms",
                "gb",
            ]
            if kw in lowered
        )

        # Honest uninflated fallback scoring
        if wc < 8 or gives_up:
            tech_score = 15 if gives_up else max(8, wc * 2)
            rel_score = 18 if gives_up else max(10, wc * 2)
            concise_score = 20
        else:
            depth_pts = min(28, int(wc * 0.4))
            tech_score = max(18, min(80, 22 + depth_pts + min(26, reasoning_hits * 9) - speech_eval["filler_count"] * 3))
            rel_score = max(20, min(82, 28 + depth_pts + min(20, reasoning_hits * 7)))
            concise_score = 78 if 40 <= wc <= 150 else (45 if wc < 25 else 60)

        grammar_score = max(25, 92 - len(speech_eval["grammar_feedback"]) * 12)
        word_sel_score = max(
            25,
            min(
                90,
                int(round(speech_eval["vocabulary_diversity"] * 105))
                - len(speech_eval.get("word_selection_feedback", [])) * 10,
            ),
        )
        delivery_score = speech_eval["fluency_score"]

        why_this_score = (
            "Answer was too brief or lacked concrete technical depth, trade-offs, and measurable impact."
            if tech_score < 50
            else "Covered basic concepts, though deeper complexity/edge-case justification would raise the bar."
        )
        verdict = (
            "Strong Hire"
            if tech_score >= 82
            else ("Hire" if tech_score >= 66 else ("Lean No-Hire" if tech_score >= 45 else "No-Hire"))
        )
        what_to_speak = (
            f"A stronger spoken response would directly address '{question_text[:80]}' by stating the core mechanism first, "
            "explaining one concrete time/memory trade-off with numbers, and finishing with an edge case or production failure mode."
        )
        word_selection_issues = list(speech_eval.get("word_selection_feedback", []))
        grammar_issues = list(speech_eval.get("grammar_feedback", []))
        improvements = list(speech_eval.get("coaching_tips", []))
        ai_graded = False
        completeness_score = max(15, min(85, int(round(min(1.0, wc / 55.0) * 85)))) if not gives_up else 15
        conceptual_score = tech_score
        reasoning_score = max(15, min(88, 25 + reasoning_hits * 14)) if not gives_up else 15
        structure_score = concise_score
        clarity_score = int(round((delivery_score + grammar_score) / 2.0))

        provider = get_ai_provider(preferred=preferred_provider)
        try:
            ai_eval = await provider.generate_json(
                system_prompt=(
                    "You are a strict FAANG Senior Staff Interviewer & Hiring Committee Evaluator. "
                    "NEVER inflate scores or flatter weak answers. Keep Technical Correctness separate from Communication Quality. Grade strictly:\n"
                    "- 0-20: 'I don't know', wrong, off-topic, or <10 words.\n"
                    "- 21-45: Vague/textbook-only, missing complexity/trade-offs/metrics, or dodges follow-up.\n"
                    "- 46-64: Partially right but lacks depth, edge cases, or clear structure.\n"
                    "- 65-79: Solid hire-bar answer with concrete reasoning and clear English.\n"
                    "- 80-94: Strong senior-level precision with trade-offs, metrics, and crisp delivery."
                ),
                prompt=(
                    f"Interview Mode: {session.interview_type} | Focus: {', '.join(session.focus_topics)}\n"
                    f"Timestamp: {timestamp_label or 'N/A'}\n"
                    f"Question: {question_text}\n"
                    f"Candidate Transcript: {transcript}\n"
                    f"Measured Delivery: {wc} words, {speech_eval['wpm']} WPM, "
                    f"{speech_eval['filler_count']} fillers, {hesitation_events} stuck pauses ({pause_duration_seconds}s).\n\n"
                    "Return JSON with keys:\n"
                    "- technical_correctness (int 0-100)\n"
                    "- conceptual_understanding (int 0-100)\n"
                    "- completeness (int 0-100)\n"
                    "- problem_solving_reasoning (int 0-100)\n"
                    "- relevance (int 0-100)\n"
                    "- clarity (int 0-100)\n"
                    "- structure (int 0-100)\n"
                    "- conciseness (int 0-100)\n"
                    "- grammar_score (int 0-100)\n"
                    "- word_selection_score (int 0-100)\n"
                    "- verdict ('No-Hire' | 'Lean No-Hire' | 'Hire' | 'Strong Hire')\n"
                    "- why_this_score (1-2 blunt sentences citing transcript evidence for technical vs communication deductions)\n"
                    "- word_selection_issues (list of {weak_phrase, suggested_words, reason}, max 3)\n"
                    "- grammar_issues (list of {original, correction, explanation}, max 3)\n"
                    "- what_you_should_have_spoken (a realistic 3-5 sentence first-person spoken script the candidate SHOULD have said on behalf of their actual experience/question)\n"
                    "- improvements (list of 2-3 specific drills/fixes)"
                ),
            )
            ai_graded = True
            for key in [
                "technical_correctness",
                "conceptual_understanding",
                "completeness",
                "problem_solving_reasoning",
                "relevance",
                "clarity",
                "structure",
                "conciseness",
                "grammar_score",
                "word_selection_score",
            ]:
                if isinstance(ai_eval.get(key), (int, float)):
                    clamped = max(0, min(100, int(round(ai_eval[key]))))
                    if key == "technical_correctness":
                        tech_score = clamped
                    elif key == "conceptual_understanding":
                        conceptual_score = clamped
                    elif key == "completeness":
                        completeness_score = clamped
                    elif key == "problem_solving_reasoning":
                        reasoning_score = clamped
                    elif key == "relevance":
                        rel_score = clamped
                    elif key == "clarity":
                        clarity_score = clamped
                    elif key == "structure":
                        structure_score = clamped
                    elif key == "conciseness":
                        concise_score = clamped
                    elif key == "grammar_score":
                        grammar_score = clamped
                    elif key == "word_selection_score":
                        word_sel_score = clamped

            if ai_eval.get("verdict") in ("No-Hire", "Lean No-Hire", "Hire", "Strong Hire"):
                verdict = str(ai_eval["verdict"])
            if ai_eval.get("why_this_score"):
                why_this_score = str(ai_eval["why_this_score"])
            if ai_eval.get("what_you_should_have_spoken"):
                what_to_speak = str(ai_eval["what_you_should_have_spoken"])
            if isinstance(ai_eval.get("word_selection_issues"), list):
                for item in ai_eval["word_selection_issues"][:3]:
                    if isinstance(item, dict) and item.get("weak_phrase") and item.get("suggested_words"):
                        word_selection_issues.append(
                            {
                                "weak_phrase": str(item["weak_phrase"]),
                                "suggested_words": str(item["suggested_words"]),
                                "reason": str(item.get("reason", "Weak or imprecise word selection")),
                            }
                        )
            if isinstance(ai_eval.get("grammar_issues"), list):
                for item in ai_eval["grammar_issues"][:3]:
                    if isinstance(item, dict) and item.get("original") and item.get("correction"):
                        grammar_issues.append(
                            {
                                "original": str(item["original"]),
                                "correction": str(item["correction"]),
                                "explanation": str(item.get("explanation", "")),
                            }
                        )
            if isinstance(ai_eval.get("improvements"), list) and ai_eval["improvements"]:
                improvements = [str(i) for i in ai_eval["improvements"][:3] if i]
        except (ProviderUnavailableError, Exception):
            ai_graded = False

        confidence_note = (
            "Evaluated using measured speech metrics + AI strict technical/communication rubric."
            if ai_graded
            else "Fallback estimate from measured WPM/fillers + heuristic depth rules (AI grader unavailable)."
        )

        metrics_json: Dict[str, Any] = {
            "timestamp": timestamp_label,
            "stuck_moments": stuck_moments or [],
            "verdict": verdict,
            "why_this_score": why_this_score,
            "confidence_note": confidence_note,
            "ai_graded": ai_graded,
            "word_selection_issues": word_selection_issues[:4],
            "measured": {
                "word_count": wc,
                "duration_seconds": speech_eval["duration_seconds"],
                "wpm": speech_eval["wpm"],
                "filler_count": speech_eval["filler_count"],
                "hesitation_events": speech_eval["hesitation_events"],
                "pause_duration_seconds": speech_eval["pause_duration_seconds"],
            },
            "estimates": {
                "relevance": rel_score,
                "technical_correctness": tech_score,
                "conciseness": concise_score,
                "grammar": grammar_score,
                "word_selection": word_sel_score,
                "delivery": delivery_score,
            },
            "technical_breakdown": {
                "accuracy": tech_score,
                "conceptual_understanding": conceptual_score,
                "completeness": completeness_score,
                "problem_solving_reasoning": reasoning_score,
                "relevance": rel_score,
            },
            "communication_breakdown": {
                "fluency": delivery_score,
                "grammar": grammar_score,
                "vocabulary": word_sel_score,
                "clarity": clarity_score,
                "structure": structure_score,
                "conciseness": concise_score,
                "delivery": delivery_score,
            },
        }

        return {
            "speech_eval": speech_eval,
            "metrics_json": metrics_json,
            "what_to_speak": what_to_speak,
            "grammar_issues": grammar_issues[:4],
            "word_selection_issues": word_selection_issues[:4],
            "improvements": improvements,
        }

    async def finalize_live_turns(
        self,
        db: Session,
        user: User,
        session_id: str,
        turns: List[Dict[str, Any]],
        full_transcript: Optional[List[Dict[str, Any]]] = None,
        vision_summary: Optional[Dict[str, Any]] = None,
        look_away_timeline: Optional[List[Dict[str, Any]]] = None,
    ) -> InterviewSessionDetail:
        """Evaluate and save all captured Q&A turns from a real-time Gemini Live video call."""
        session = db.scalar(
            select(InterviewSession).where(
                InterviewSession.id == session_id,
                InterviewSession.user_id == user.id,
            )
        )
        if session is None:
            raise KeyError("Interview session not found.")

        pref_provider = user.profile.ai_provider_preference if user.profile else None
        for idx, turn in enumerate(turns, start=1):
            q_text = str(turn.get("question") or f"Interview Question {idx}").strip()
            a_text = str(turn.get("answer") or "").strip()
            if not a_text:
                continue
            dur = float(turn.get("duration_seconds") or 12.0)
            stuck_moments = turn.get("stuck_moments") or []
            hes_count = int(turn.get("hesitation_events") or len(stuck_moments))
            pause_sec = float(
                turn.get("pause_duration_seconds")
                or sum(float(m.get("pause_sec", 0.0)) for m in stuck_moments)
            )
            ts_label = str(turn.get("timestamp_label") or "")

            ev = await self._evaluate_interview_turn_strict(
                session=session,
                question_text=q_text,
                transcript=a_text,
                duration_seconds=dur,
                hesitation_events=hes_count,
                pause_duration_seconds=pause_sec,
                timestamp_label=ts_label,
                stuck_moments=stuck_moments,
                preferred_provider=pref_provider,
            )
            speech_eval = ev["speech_eval"]
            ans = InterviewAnswer(
                session_id=session.id,
                question_index=idx,
                question_text=q_text,
                is_follow_up=(idx > 1),
                transcript=a_text,
                duration_seconds=speech_eval["duration_seconds"],
                word_count=speech_eval["word_count"],
                wpm=speech_eval["wpm"],
                hesitation_events=speech_eval["hesitation_events"],
                pause_duration_seconds=speech_eval["pause_duration_seconds"],
                filler_words=speech_eval["filler_breakdown"],
                metrics_json=ev["metrics_json"],
                corrected_answer=speech_eval["corrected_answer"],
                stronger_alternative=ev["what_to_speak"],
                mistakes=ev["grammar_issues"],
                improvements=ev["improvements"],
            )
            db.add(ans)
            for issue in ev["grammar_issues"][:2]:
                record_mistake(
                    db=db,
                    user_id=user.id,
                    source_module="interview",
                    category="grammar",
                    prompt_context=q_text[:140],
                    original_text=issue["original"],
                    corrected_text=issue["correction"],
                    explanation=issue.get("explanation", ""),
                )
            for ws in ev["word_selection_issues"][:2]:
                record_mistake(
                    db=db,
                    user_id=user.id,
                    source_module="interview",
                    category="vocabulary",
                    prompt_context=q_text[:140],
                    original_text=ws["weak_phrase"],
                    corrected_text=ws["suggested_words"],
                    explanation=ws.get("reason", ""),
                )

        db.commit()
        return self.finish_interview(
            db=db,
            user=user,
            session_id=session_id,
            full_transcript=full_transcript,
            vision_summary=vision_summary,
            look_away_timeline=look_away_timeline,
        )

    def finish_interview(
        self,
        db: Session,
        user: User,
        session_id: str,
        full_transcript: Optional[List[Dict[str, Any]]] = None,
        vision_summary: Optional[Dict[str, Any]] = None,
        look_away_timeline: Optional[List[Dict[str, Any]]] = None,
    ) -> InterviewSessionDetail:
        session = db.scalar(
            select(InterviewSession).where(
                InterviewSession.id == session_id,
                InterviewSession.user_id == user.id,
            )
        )
        if session is None:
            raise KeyError("Interview session not found.")

        answers = list(
            db.scalars(
                select(InterviewAnswer)
                .where(InterviewAnswer.session_id == session.id)
                .order_by(InterviewAnswer.question_index.asc(), InterviewAnswer.id.asc())
            )
        )

        if answers:
            tech_scores = [
                a.metrics_json.get("estimates", {}).get("technical_correctness", 35)
                for a in answers
            ]
            comm_scores = [
                int(
                    round(
                        (
                            a.metrics_json.get("estimates", {}).get("delivery", 40)
                            + a.metrics_json.get("estimates", {}).get("conciseness", 40)
                            + a.metrics_json.get("estimates", {}).get("grammar", 40)
                            + a.metrics_json.get("estimates", {}).get(
                                "word_selection",
                                a.metrics_json.get("estimates", {}).get("vocabulary", 40),
                            )
                        )
                        / 4.0
                    )
                )
                for a in answers
            ]
            technical_score = int(round(sum(tech_scores) / len(tech_scores)))
            communication_score = int(round(sum(comm_scores) / len(comm_scores)))
            overall_score = int(round((technical_score + communication_score) / 2.0))
            total_fillers = sum(sum(a.filler_words.values()) for a in answers)
            avg_wpm = round(sum(a.wpm for a in answers) / len(answers), 1)
            total_hesitations = sum(a.hesitation_events for a in answers)
        else:
            technical_score = 0
            communication_score = 0
            overall_score = 0
            total_fillers = 0
            avg_wpm = 0.0
            total_hesitations = 0

        if overall_score >= 80:
            hiring_verdict = "Strong Hire"
        elif overall_score >= 65:
            hiring_verdict = "Hire"
        elif overall_score >= 45:
            hiring_verdict = "Lean No-Hire"
        else:
            hiring_verdict = "No-Hire"

        # Build fallback transcript if not provided by live WS
        transcript_log = full_transcript or []
        if not transcript_log and answers:
            for a in answers:
                ts = a.metrics_json.get("timestamp", f"Turn {a.question_index}")
                transcript_log.append(
                    {"speaker": "interviewer", "start_time": ts, "end_time": ts, "text": a.question_text}
                )
                transcript_log.append(
                    {
                        "speaker": "candidate",
                        "start_time": ts,
                        "end_time": ts,
                        "text": a.transcript,
                        "stuck_moments": a.metrics_json.get("stuck_moments", []),
                    }
                )

        stuck_timeline: List[Dict[str, Any]] = []
        for a in answers:
            for m in a.metrics_json.get("stuck_moments", []):
                stuck_timeline.append(
                    {
                        "question_index": a.question_index,
                        "at": m.get("at", ""),
                        "pause_sec": m.get("pause_sec", 0),
                    }
                )

        summary_report = {
            "answers_evaluated": len(answers),
            "hiring_bar_verdict": hiring_verdict,
            "measured_totals": {
                "avg_wpm": avg_wpm,
                "total_fillers": total_fillers,
                "total_hesitations": total_hesitations,
            },
            "full_transcript": transcript_log,
            "stuck_timeline": stuck_timeline,
            "vision_summary": vision_summary,
            "look_away_timeline": look_away_timeline or [],
            "note": "Strict rubric evaluation combining measured delivery metrics, hesitation timestamps, camera eye-contact presence, and AI/rule technical & word-selection grading.",
        }

        session.status = "completed"
        session.overall_score = overall_score
        session.technical_score = technical_score
        session.communication_score = communication_score
        session.summary_report = summary_report
        session.ended_at = datetime.now(timezone.utc)

        if answers:
            total_secs = sum(a.duration_seconds for a in answers)
            log_study_minutes(db, user, max(4, int(round(total_secs / 60.0)) + 3), "interview")
            recalculate_profile_scores(db, user)

        db.commit()
        db.refresh(session)
        return self._to_session_detail(session, answers)

    def list_interviews(
        self, db: Session, user: User
    ) -> List[InterviewSessionDetail]:
        sessions = list(
            db.scalars(
                select(InterviewSession)
                .where(InterviewSession.user_id == user.id)
                .order_by(InterviewSession.created_at.desc())
                .limit(15)
            )
        )
        result: List[InterviewSessionDetail] = []
        for s in sessions:
            answers = list(
                db.scalars(
                    select(InterviewAnswer)
                    .where(InterviewAnswer.session_id == s.id)
                    .order_by(InterviewAnswer.question_index.asc())
                )
            )
            result.append(self._to_session_detail(s, answers))
        return result

    def get_interview_detail(
        self, db: Session, user: User, session_id: str
    ) -> InterviewSessionDetail:
        session = db.scalar(
            select(InterviewSession).where(
                InterviewSession.id == session_id,
                InterviewSession.user_id == user.id,
            )
        )
        if session is None:
            raise KeyError("Interview session not found.")
        answers = list(
            db.scalars(
                select(InterviewAnswer)
                .where(InterviewAnswer.session_id == session.id)
                .order_by(InterviewAnswer.question_index.asc())
            )
        )
        return self._to_session_detail(session, answers)

    @staticmethod
    def _default_interview_question(
        interview_type: str, topics: List[str], question_index: int, jd: str
    ) -> str:
        topic = topics[(question_index - 1) % len(topics)] if topics else "Software Engineering"
        if interview_type == "HR":
            prompts = [
                "Tell me about your engineering background and what motivates your transition toward Software & AI/ML roles.",
                "Describe a time you received critical feedback on your work. How did you respond?",
                "How do you stay disciplined when learning complex technical concepts under tight deadlines?",
                "Why are you interested in this role, and what kind of team culture brings out your best work?",
            ]
            return prompts[(question_index - 1) % len(prompts)]
        if interview_type == "Behavioral":
            prompts = [
                "Tell me about a challenging team disagreement over a technical decision. How did you resolve it?",
                "Describe a situation where a project deadline slipped or requirements changed suddenly.",
                "Share an example of taking ownership of an ambiguous problem without clear instructions.",
                "Tell me about a mistake you made in code or analysis and what changed afterward.",
            ]
            return prompts[(question_index - 1) % len(prompts)]
        if interview_type == "Project-Based":
            prompts = [
                f"Walk me through your flagship project involving {topic}: what problem did it solve, and why did you choose that architecture?",
                "What was the hardest performance, accuracy, or scalability bottleneck in that project?",
                "If traffic or dataset size grew 10x tomorrow, which component would break first and how would you redesign it?",
                "How did you validate correctness or evaluate quality before shipping?",
            ]
            return prompts[(question_index - 1) % len(prompts)]
        if interview_type == "Pressure":
            prompts = [
                f"You have 60 seconds: justify why we should pick {topic} over simpler alternatives without using buzzwords.",
                "Wait—that approach sounds expensive in memory and latency. Why shouldn't an interviewer reject it immediately?",
                "If an experiment or service crashes in production 10 minutes before a demo, walk me through your exact triage order.",
                "Summarize your strongest engineering contribution in two crisp sentences.",
            ]
            return prompts[(question_index - 1) % len(prompts)]

        # Technical mode
        jd_hint = " (aligned with your pasted job description)" if jd.strip() else ""
        if question_index == 1:
            return f"Let's start with {topic}{jd_hint}: explain a core mechanism or data structure in {topic} and its time/memory trade-offs."
        if question_index == 2:
            return f"Suppose you are building a real-time service using {topic}. How would you diagnose and eliminate tail-latency spikes?"
        if question_index == 3:
            return f"Compare two competing design patterns or algorithms in {topic} and explain when each one fails."
        return f"Finally, how does {topic} connect to reliability and maintainability in production AI/software systems?"

    @staticmethod
    def _to_answer_out(a: InterviewAnswer) -> InterviewAnswerOut:
        return InterviewAnswerOut(
            id=a.id,
            question_index=a.question_index,
            question_text=a.question_text,
            is_follow_up=a.is_follow_up,
            transcript=a.transcript,
            duration_seconds=a.duration_seconds,
            word_count=a.word_count,
            wpm=a.wpm,
            hesitation_events=a.hesitation_events,
            pause_duration_seconds=a.pause_duration_seconds,
            filler_words=a.filler_words,
            metrics_json=a.metrics_json,
            corrected_answer=a.corrected_answer,
            stronger_alternative=a.stronger_alternative,
            mistakes=a.mistakes,
            improvements=a.improvements,
            created_at=a.created_at,
        )

    def _to_session_detail(
        self, s: InterviewSession, answers: List[InterviewAnswer]
    ) -> InterviewSessionDetail:
        return InterviewSessionDetail(
            id=s.id,
            title=s.title,
            interview_type=s.interview_type,
            job_description=s.job_description,
            focus_topics=s.focus_topics,
            status=s.status,
            overall_score=s.overall_score,
            technical_score=s.technical_score,
            communication_score=s.communication_score,
            summary_report=s.summary_report,
            answers=[self._to_answer_out(a) for a in answers],
            created_at=s.created_at,
            ended_at=s.ended_at,
        )


phase456_service = Phase456Service()

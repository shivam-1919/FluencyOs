"""Phase 3 service: Initial CEFR Assessment, Reading Studio, and Daily Quiz with mistake revision."""

from datetime import datetime, timezone
import random
from typing import Any, Dict, List, Optional
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.learning import (
    AssessmentResult,
    GeneratedQuiz,
    MistakeLog,
    QuizAttempt,
    ReadingSession,
)
from app.models.user import User
from app.schemas.phase3 import (
    AssessmentQuestion,
    AssessmentResultResponse,
    AssessmentStartResponse,
    AssessmentSubmitRequest,
    DifficultWord,
    QuizGenerateResponse,
    QuizQuestion,
    QuizQuestionFeedback,
    QuizResultResponse,
    QuizSubmitRequest,
    ReadingEvaluationResponse,
    ReadingPassageResponse,
    ReadingSubmitRequest,
)
from app.services.ai_provider import ProviderUnavailableError, get_ai_provider
from app.services.learning_utils import (
    apply_spaced_repetition_review,
    log_study_minutes,
    recalculate_profile_scores,
    record_mistake,
    score_to_cefr,
    upsert_skill_score,
)
from app.services.speech_analyzer import (
    compute_measured_speech_metrics,
    compute_reading_accuracy,
    detect_rule_grammar_issues,
)

ASSESSMENT_BANK = [
    {
        "id": "ag1",
        "section": "grammar",
        "prompt": "Choose the grammatically accurate sentence for a code review update:",
        "options": [
            "We need to discuss about the memory leak before merge.",
            "We need to discuss the memory leak before merging.",
            "We are agree to discuss the memory leak before merge.",
            "We did fixed the memory leak yesterday.",
        ],
        "correct": 1,
        "explanation": "'Discuss' takes a direct object without 'about', and 'before merging' uses the proper gerund.",
    },
    {
        "id": "ag2",
        "section": "grammar",
        "prompt": "Select the best completion: 'If our indexing pipeline ___ faster, queries would finish under 50 ms.'",
        "options": ["is", "were", "will be", "has been"],
        "correct": 1,
        "explanation": "Second conditional for hypothetical present situations uses 'were' + 'would'.",
    },
    {
        "id": "ag3",
        "section": "grammar",
        "prompt": "Which sentence uses articles and uncountable nouns correctly?",
        "options": [
            "The model needs more training datas and an advice.",
            "A model needs more training data and helpful feedback.",
            "Model needs an training data and feedbacks.",
            "The model need more training data and advices.",
        ],
        "correct": 1,
        "explanation": "'Data' and 'feedback' are uncountable nouns in English and do not take '-s'.",
    },
    {
        "id": "av1",
        "section": "vocabulary",
        "prompt": "In a system design interview, what does 'trade-off' mean?",
        "options": [
            "Removing all dependencies from a project",
            "Balancing competing qualities like latency versus memory cost",
            "Replacing C++ code with Python scripts",
            "Shipping code without unit tests",
        ],
        "correct": 1,
        "explanation": "A trade-off is an engineering compromise between two desirable properties.",
    },
    {
        "id": "av2",
        "section": "vocabulary",
        "prompt": "Choose the most natural professional phrasing for an API delay:",
        "options": [
            "The server is doing slow response because of heavy traffic.",
            "The endpoint is experiencing elevated latency under peak load.",
            "The API has big slowness when users come.",
            "The backend is very tired right now.",
        ],
        "correct": 1,
        "explanation": "'Experiencing elevated latency under peak load' is clear, concise international engineering English.",
    },
    {
        "id": "ar1",
        "section": "reading",
        "passage": (
            "Retrieval-Augmented Generation (RAG) reduces hallucinations by grounding an LLM's "
            "response in verified external documents fetched at query time. However, if chunking "
            "splits key definitions across boundaries, retrieval recall drops sharply."
        ),
        "prompt": "According to the passage, what causes retrieval recall to drop in RAG?",
        "options": [
            "Using external documents at query time",
            "Splitting key definitions across chunk boundaries",
            "Reducing hallucinations during generation",
            "Indexing verified documentation",
        ],
        "correct": 1,
        "explanation": "The passage explicitly warns that splitting key definitions across chunk boundaries hurts recall.",
    },
    {
        "id": "al1",
        "section": "listening",
        "audio_script": (
            "During yesterday's sprint retrospective, the backend lead noted that switching our "
            "cache eviction policy from FIFO to LRU cut database read load by thirty-five percent."
        ),
        "prompt": "Listen to the clip. What reduced the database read load by 35%?",
        "options": [
            "Adding two new database replicas",
            "Changing cache eviction from FIFO to LRU",
            "Rewriting the frontend in TypeScript",
            "Disabling caching during peak hours",
        ],
        "correct": 1,
        "explanation": "The speaker stated that switching cache eviction from FIFO to LRU reduced read load by 35%.",
    },
    {
        "id": "al2",
        "section": "listening",
        "audio_script": (
            "Please keep your project introduction under forty-five seconds, then walk the "
            "interviewer through one concrete bottleneck you solved."
        ),
        "prompt": "Listen to the coaching tip. What should follow the 45-second project intro?",
        "options": [
            "Listing every library in package.json",
            "Explaining one concrete bottleneck you solved",
            "Asking about salary expectations immediately",
            "Reading your entire resume line by line",
        ],
        "correct": 1,
        "explanation": "The tip recommends transitioning directly into one specific bottleneck and solution.",
    },
]

READ_ALOUD_BASELINE = (
    "In modern C++ and machine learning systems, predictable latency matters as much as raw throughput."
)
SPEAKING_BASELINE_PROMPT = (
    "Introduce yourself in 3–4 sentences, mention one CS or AI/ML topic you enjoy, and explain why clarity in English matters for your career."
)

READING_PASSAGES = {
    "A1-A2": [
        {
            "title": "Writing Clean Functions Every Day",
            "topic": "Software Development",
            "passage_text": (
                "Clean functions make software easier to read and test. When a function does one clear job, "
                "other engineers can understand it quickly. Use simple names for variables and keep each block short. "
                "Before you push your code, read it once from top to bottom and remove unused lines."
            ),
            "difficult_words": [
                {"word": "software", "syllables": "SOFT-ware", "tip": "Stress the first syllable cleanly."},
                {"word": "variables", "syllables": "VAIR-ee-uh-buhlz", "tip": "Keep all four syllables light and even."},
                {"word": "understand", "syllables": "un-der-STAND", "tip": "Strong final stress on 'stand'."},
            ],
        },
    ],
    "B1-B2": [
        {
            "title": "Balancing Latency and Accuracy in Generative AI",
            "topic": "Generative AI",
            "passage_text": (
                "Deploying a generative AI feature on resource-constrained hardware requires deliberate architectural trade-offs. "
                "Instead of invoking a massive model for every request, engineers often route routine classification tasks to a compact "
                "local model and reserve larger models for complex reasoning. Streaming partial tokens to the interface also improves "
                "perceived responsiveness while keeping memory usage predictable."
            ),
            "difficult_words": [
                {"word": "architectural", "syllables": "ar-ki-TEK-chur-ul", "tip": "Clear 'tek' stress in the middle."},
                {"word": "classification", "syllables": "klas-uh-fi-KAY-shun", "tip": "Stress falls on 'KAY'."},
                {"word": "responsiveness", "syllables": "ri-SPON-siv-nes", "tip": "Stress 'SPON' and finish the final '-s'."},
            ],
        },
        {
            "title": "How Memory Locality Shapes C++ Performance",
            "topic": "C++ & Systems",
            "passage_text": (
                "Algorithmic time complexity alone rarely predicts real-world C++ runtime speed. Contiguous containers such as std::vector "
                "benefit from CPU cache prefetching because adjacent elements sit together in memory. By contrast, pointer-heavy linked "
                "structures frequently trigger cache misses, forcing the processor to stall while fetching data from main RAM."
            ),
            "difficult_words": [
                {"word": "contiguous", "syllables": "kun-TIG-yoo-us", "tip": "Hard 'g' sound on 'TIG'."},
                {"word": "prefetching", "syllables": "pree-FETCH-ing", "tip": "Crisp 'f' and 'ch' consonant transition."},
                {"word": "processor", "syllables": "PROS-es-er", "tip": "First syllable stressed in international English."},
            ],
        },
    ],
    "C1-C2": [
        {
            "title": "Evaluating Retrieval Pipelines Without Ground-Truth Drift",
            "topic": "NLP & RAG Systems",
            "passage_text": (
                "Production retrieval-augmented systems degrade silently when embedding models, chunking heuristics, and upstream "
                "document schemas evolve asynchronously. Rigorous evaluation separates retrieval recall from generator faithfulness "
                "using curated adversarial queries. Without automated regression checks across both layers, teams frequently misdiagnose "
                "prompt brittleness as a retrieval failure."
            ),
            "difficult_words": [
                {"word": "asynchronously", "syllables": "ay-SING-kruh-nus-lee", "tip": "Pronounce 'sync' cleanly before '-ronously'."},
                {"word": "adversarial", "syllables": "ad-ver-SAIR-ee-ul", "tip": "Stress on 'SAIR'."},
                {"word": "faithfulness", "syllables": "FAYTH-ful-nes", "tip": "Gentle 'th' before 'ful'."},
            ],
        },
    ],
}

DAILY_QUIZ_BANK = [
    {
        "id": "q_gram_1",
        "category": "Grammar",
        "prompt": "Choose the correct sentence for explaining a database index:",
        "options": [
            "A B-tree index speeds up range queries significantly.",
            "A B-tree index speed up range queries significant.",
            "An B-tree index speeding up range queries.",
            "The B-tree index is speed up range queries.",
        ],
        "correct": 0,
        "explanation": "Singular subject 'A B-tree index' takes 'speeds up' and adverb 'significantly'.",
    },
    {
        "id": "q_gram_2",
        "category": "Grammar",
        "prompt": "Fix the common mistake: 'Can you explain me how Dijkstra's algorithm works?'",
        "options": [
            "Can you explain to me how Dijkstra's algorithm works?",
            "Can you explain me that how Dijkstra's algorithm works?",
            "Can you explaining me how Dijkstra's algorithm works?",
            "Can you explain for me how works Dijkstra's algorithm?",
        ],
        "correct": 0,
        "explanation": "'Explain' requires 'to [person]' — never 'explain me'.",
    },
    {
        "id": "q_vocab_1",
        "category": "Vocabulary",
        "prompt": "Which word best replaces 'make smaller' in: 'We quantized the model to ___ memory footprint'?",
        "options": ["inflate", "minimize", "complicate", "postpone"],
        "correct": 1,
        "explanation": "'Minimize' or 'reduce' is concise, natural technical English.",
    },
    {
        "id": "q_sent_1",
        "category": "Sentence Formation",
        "prompt": "Arrange the cleanest sentence for a project interview:",
        "options": [
            "Because we added Redis caching, API p95 latency dropped from 420 ms to 95 ms.",
            "API p95 latency dropped from 420 ms to 95 ms because of we added Redis caching.",
            "Because adding Redis caching, our API dropped latency 420 ms to 95 ms.",
            "We added Redis caching so therefore p95 latency dropped 420 ms to 95 ms.",
        ],
        "correct": 0,
        "explanation": "Avoid 'because of' before a full clause and avoid double connectors like 'so therefore'.",
    },
    {
        "id": "q_word_1",
        "category": "Word Selection",
        "prompt": "Pick the most natural connector: 'Python is great for rapid ML prototyping; ___, C++ excels in low-latency inference.'",
        "options": ["conversely", "moreover", "similarly", "besides"],
        "correct": 0,
        "explanation": "'Conversely' signals a clear contrast between two strengths.",
    },
    {
        "id": "q_listen_1",
        "category": "Listening",
        "audio_script": (
            "Our neural ranking model improved click-through rate by four percent, "
            "but inference cost doubled until we distilled it into a smaller student network."
        ),
        "prompt": "Listen carefully. How did the team solve the doubled inference cost?",
        "options": [
            "They rolled back the neural ranking model permanently.",
            "They distilled it into a smaller student network.",
            "They moved training from GPU to CPU.",
            "They stopped tracking click-through rate.",
        ],
        "correct": 1,
        "explanation": "Knowledge distillation compressed the model into a smaller student network.",
    },
    {
        "id": "q_sit_1",
        "category": "Situational Communication",
        "prompt": "An interviewer asks a question you don't fully know. What is the strongest response?",
        "options": [
            "I don't know anything about that, next question.",
            "I haven't implemented that in production yet, but based on how OS paging works, I would reason about it this way...",
            "Yes, I am an expert in it, let me guess randomly.",
            "Maybe it is something in Python, I am not sure.",
        ],
        "correct": 1,
        "explanation": "Honesty paired with structured first-principles reasoning builds interviewer trust.",
    },
]


class Phase3Service:
    def get_assessment_questions(self) -> AssessmentStartResponse:
        questions = [
            AssessmentQuestion(
                id=item["id"],
                section=item["section"],
                prompt=item["prompt"],
                passage=item.get("passage"),
                audio_script=item.get("audio_script"),
                options=item["options"],
            )
            for item in ASSESSMENT_BANK
        ]
        return AssessmentStartResponse(
            questions=questions,
            read_aloud_sentence=READ_ALOUD_BASELINE,
            speaking_prompt=SPEAKING_BASELINE_PROMPT,
        )

    def submit_assessment(
        self, db: Session, user: User, payload: AssessmentSubmitRequest
    ) -> AssessmentResultResponse:
        section_totals: Dict[str, List[bool]] = {
            "grammar": [],
            "vocabulary": [],
            "reading": [],
            "listening": [],
        }

        for item in ASSESSMENT_BANK:
            selected = payload.answers.get(item["id"])
            is_correct = selected == item["correct"]
            section_totals[item["section"]].append(is_correct)
            if not is_correct and selected is not None:
                record_mistake(
                    db=db,
                    user_id=user.id,
                    source_module="assessment",
                    category=item["section"],
                    prompt_context=item["prompt"],
                    original_text=item["options"][selected]
                    if 0 <= selected < len(item["options"])
                    else "No selection",
                    corrected_text=item["options"][item["correct"]],
                    explanation=item["explanation"],
                )

        def _pct(flags: List[bool]) -> int:
            if not flags:
                return 0
            return int(round((sum(1 for f in flags if f) / len(flags)) * 100))

        grammar_score = _pct(section_totals["grammar"])
        vocabulary_score = _pct(section_totals["vocabulary"])
        reading_score = _pct(section_totals["reading"])
        listening_score = _pct(section_totals["listening"])

        # Evaluate read-aloud pronunciation estimate honestly
        read_eval = compute_reading_accuracy(
            READ_ALOUD_BASELINE, payload.read_aloud_transcript
        )
        pronunciation_est = read_eval["accuracy_pct"] if payload.read_aloud_transcript.strip() else 40

        # Evaluate open speaking sample
        speaking_metrics = compute_measured_speech_metrics(
            transcript=payload.speaking_transcript,
            duration_seconds=payload.speaking_duration_seconds,
        )
        speaking_score = (
            speaking_metrics["fluency_score"]
            if payload.speaking_transcript.strip()
            else 35
        )

        overall_score = int(
            round(
                (
                    grammar_score
                    + vocabulary_score
                    + reading_score
                    + listening_score
                    + speaking_score
                    + pronunciation_est
                )
                / 6.0
            )
        )
        cefr_level = score_to_cefr(overall_score)

        summary_notes = (
            f"Baseline CEFR estimated at {cefr_level} ({overall_score}/100). "
            f"Grammar {grammar_score}%, Vocabulary {vocabulary_score}%, Reading {reading_score}%, "
            f"Listening {listening_score}%, Speaking {speaking_score}%, Pronunciation (Estimate) {pronunciation_est}%."
        )

        record = AssessmentResult(
            user_id=user.id,
            cefr_level=cefr_level,
            overall_score=overall_score,
            grammar_score=grammar_score,
            vocabulary_score=vocabulary_score,
            reading_score=reading_score,
            listening_score=listening_score,
            speaking_score=speaking_score,
            pronunciation_estimate=pronunciation_est,
            summary_notes=summary_notes,
        )
        db.add(record)

        upsert_skill_score(db, user.id, "grammar", grammar_score, "measured", f"Assessment: {grammar_score}%")
        upsert_skill_score(db, user.id, "vocabulary", vocabulary_score, "measured", f"Assessment: {vocabulary_score}%")
        upsert_skill_score(db, user.id, "reading", reading_score, "measured", f"Assessment: {reading_score}%")
        upsert_skill_score(db, user.id, "listening", listening_score, "measured", f"Assessment: {listening_score}%")
        upsert_skill_score(
            db,
            user.id,
            "fluency",
            speaking_score,
            "measured" if payload.speaking_transcript.strip() else "estimate",
            f"Speaking sample: {speaking_metrics['wpm']} WPM",
        )
        upsert_skill_score(
            db,
            user.id,
            "pronunciation",
            pronunciation_est,
            "estimate",
            "Read-aloud transcript match estimate",
        )
        log_study_minutes(db, user, 10, "assessment")
        recalculate_profile_scores(db, user)
        db.commit()
        db.refresh(record)

        return AssessmentResultResponse(
            id=record.id,
            cefr_level=record.cefr_level,
            overall_score=record.overall_score,
            grammar_score=record.grammar_score,
            vocabulary_score=record.vocabulary_score,
            reading_score=record.reading_score,
            listening_score=record.listening_score,
            speaking_score=record.speaking_score,
            pronunciation_estimate=record.pronunciation_estimate,
            summary_notes=record.summary_notes,
            created_at=record.created_at,
        )

    async def generate_reading_passage(
        self,
        user: User,
        topic_override: Optional[str] = None,
        level_override: Optional[str] = None,
    ) -> ReadingPassageResponse:
        allowed_levels = {"A1", "A2", "B1", "B2", "C1", "C2"}
        cleaned_level = (level_override or "").strip().upper()
        cefr = (
            cleaned_level
            if cleaned_level in allowed_levels
            else (user.profile.current_cefr_level if user.profile else "B1")
        )
        if cefr in ("Unassessed", "B1", "B2"):
            band = "B1-B2"
        elif cefr in ("A1", "A2"):
            band = "A1-A2"
        else:
            band = "C1-C2"

        topics = (
            user.profile.technical_topics
            if user.profile and user.profile.technical_topics
            else ["C++", "DSA", "Machine Learning", "Generative AI"]
        )
        chosen_topic = topic_override or random.choice(topics)
        pref_provider = user.profile.ai_provider_preference if user.profile else None

        try:
            provider = get_ai_provider(preferred=pref_provider)
            ai_data = await provider.generate_json(
                system_prompt="You create engaging technical & professional English reading passages for CEFR learners.",
                prompt=(
                    f"Create a 75–110 word English reading passage at CEFR level {cefr if cefr != 'Unassessed' else 'B1'} "
                    f"about '{chosen_topic}'. Return JSON with keys: "
                    "title (string), passage_text (string), difficult_words (list of 3 objects {word, syllables, tip})."
                ),
            )
            text = str(ai_data.get("passage_text", "")).strip()
            if text:
                words = [
                    DifficultWord(
                        word=str(w.get("word", "")),
                        syllables=str(w.get("syllables", "")),
                        tip=str(w.get("tip", "")),
                    )
                    for w in ai_data.get("difficult_words", [])[:4]
                    if isinstance(w, dict) and w.get("word")
                ]
                return ReadingPassageResponse(
                    title=str(ai_data.get("title") or f"{chosen_topic} Practice Passage"),
                    cefr_level=cefr if cefr != "Unassessed" else "B1",
                    topic=chosen_topic,
                    passage_text=text,
                    word_count=len(text.split()),
                    difficult_words=words,
                    source=provider.name,
                )
        except (ProviderUnavailableError, Exception):
            pass

        sample = random.choice(READING_PASSAGES[band])
        return ReadingPassageResponse(
            title=sample["title"],
            cefr_level=cefr if cefr != "Unassessed" else band,
            topic=sample["topic"],
            passage_text=sample["passage_text"],
            word_count=len(sample["passage_text"].split()),
            difficult_words=[DifficultWord(**w) for w in sample["difficult_words"]],
            source="curated-level-bank",
        )

    def submit_reading_session(
        self, db: Session, user: User, payload: ReadingSubmitRequest
    ) -> ReadingEvaluationResponse:
        acc = compute_reading_accuracy(payload.passage_text, payload.spoken_transcript)
        spoken_words = len(payload.spoken_transcript.split())
        safe_dur = max(1.0, payload.duration_seconds)
        wpm = round((spoken_words / safe_dur) * 60.0, 1) if spoken_words > 0 else 0.0

        feedback_parts = []
        if wpm == 0:
            feedback_parts.append("No speech transcript captured; use microphone reading or type what you read.")
        elif wpm < 105:
            feedback_parts.append(f"Reading pace was {wpm} WPM (measured). Aim for 120–145 WPM for natural flow.")
        elif wpm > 170:
            feedback_parts.append(f"Reading pace was brisk ({wpm} WPM). Slow slightly around technical terms.")
        else:
            feedback_parts.append(f"Well-paced reading at {wpm} WPM (measured).")

        if payload.pause_count > 4:
            feedback_parts.append(f"Detected {payload.pause_count} pauses; preview difficult words before reading aloud.")

        pronunciation_note = (
            f"Word-recognition match estimate: {acc['accuracy_pct']}%. "
            + (
                f"Review pronunciation of: {', '.join(acc['missed_words'])}."
                if acc["missed_words"]
                else "All key longer words matched cleanly."
            )
        )

        session = ReadingSession(
            user_id=user.id,
            passage_title=payload.title,
            cefr_level=payload.cefr_level,
            topic=payload.topic,
            passage_text=payload.passage_text,
            word_count=len(payload.passage_text.split()),
            spoken_transcript=payload.spoken_transcript,
            duration_seconds=payload.duration_seconds,
            wpm=wpm,
            pause_count=payload.pause_count,
            accuracy_pct=acc["accuracy_pct"],
            difficult_words=[w.model_dump() for w in payload.difficult_words],
            feedback_notes=" ".join(feedback_parts),
        )
        db.add(session)

        for missed_word in acc["missed_words"][:3]:
            record_mistake(
                db=db,
                user_id=user.id,
                source_module="reading",
                category="pronunciation",
                prompt_context=payload.title,
                original_text=missed_word,
                corrected_text=missed_word,
                explanation="Missed or misrecognized during read-aloud practice; listen and repeat slowly.",
            )

        if spoken_words > 0:
            upsert_skill_score(db, user.id, "reading", max(45, acc["accuracy_pct"]), "measured", f"Reading accuracy {acc['accuracy_pct']}%")
            upsert_skill_score(db, user.id, "pronunciation", max(40, acc["accuracy_pct"]), "estimate", "Read-aloud recognition match")
            log_study_minutes(db, user, max(2, int(round(payload.duration_seconds / 60.0)) + 2), "reading")
            recalculate_profile_scores(db, user)

        db.commit()
        db.refresh(session)
        return ReadingEvaluationResponse(
            id=session.id,
            wpm=session.wpm,
            pause_count=session.pause_count,
            accuracy_pct=session.accuracy_pct,
            missed_words=acc["missed_words"],
            feedback_notes=session.feedback_notes,
            pronunciation_note=pronunciation_note,
            created_at=session.created_at,
        )

    async def generate_daily_quiz(self, db: Session, user: User) -> QuizGenerateResponse:
        now = datetime.now(timezone.utc)
        due_mistakes = list(
            db.scalars(
                select(MistakeLog)
                .where(
                    MistakeLog.user_id == user.id,
                    MistakeLog.mastered.is_(False),
                    MistakeLog.next_review_at <= now,
                )
                .order_by(MistakeLog.repeat_count.desc(), MistakeLog.next_review_at.asc())
                .limit(3)
            )
        )

        questions: List[QuizQuestion] = []
        revision_added = 0
        for m in due_mistakes:
            if m.original_text == m.corrected_text:
                # Pronunciation / missed word revision card
                questions.append(
                    QuizQuestion(
                        id=f"rev_{m.id}",
                        category="Revision · Pronunciation",
                        prompt=f"Pronunciation revision from '{m.prompt_context[:70]}': Listen and pick the exact target word to practice clearly.",
                        audio_script=m.corrected_text,
                        options=[
                            m.corrected_text,
                            f"{m.corrected_text} (skip)",
                            "Not sure",
                        ],
                        is_revision=True,
                        mistake_id=m.id,
                    )
                )
                revision_added += 1
                continue
            opts = [
                m.corrected_text,
                m.original_text,
                f"{m.original_text} (unchanged)",
            ]
            questions.append(
                QuizQuestion(
                    id=f"rev_{m.id}",
                    category=f"Revision · {m.category.title()}",
                    prompt=f"Previous mistake revision: Which phrasing is correct? ({m.prompt_context[:110]})",
                    options=opts,
                    is_revision=True,
                    mistake_id=m.id,
                )
            )
            revision_added += 1

        cefr = user.profile.current_cefr_level if user.profile else "B1"
        topics = (
            user.profile.technical_topics
            if user.profile and user.profile.technical_topics
            else ["C++", "DSA", "Python", "Machine Learning", "Generative AI"]
        )
        pref_provider = user.profile.ai_provider_preference if user.profile else None

        ai_questions_added = 0
        try:
            provider = get_ai_provider(preferred=pref_provider)
            ai_data = await provider.generate_json(
                system_prompt=(
                    "You generate personalized English quizzes for a Computer Science / AI-ML learner. "
                    "Prefer natural international English."
                ),
                prompt=(
                    f"CEFR Level: {cefr if cefr != 'Unassessed' else 'B1'}. "
                    f"Topics: {', '.join(topics[:4])}.\n"
                    "Generate 3 multiple-choice questions covering: (1) Word Selection, (2) Grammar / Sentence Formation, "
                    "and (3) Situational Communication.\n"
                    "Return JSON with key 'questions': list of 3 objects, each with: "
                    "category (string), prompt (string), options (list of 4 strings), correct (int 0-3), explanation (string)."
                ),
            )
            raw_qs = ai_data.get("questions", [])
            if isinstance(raw_qs, list) and raw_qs:
                quiz_id = f"gq-{uuid.uuid4().hex[:8]}"
                stored_items: List[Dict[str, Any]] = []
                for idx, item in enumerate(raw_qs[:3]):
                    if (
                        isinstance(item, dict)
                        and item.get("prompt")
                        and isinstance(item.get("options"), list)
                        and len(item["options"]) >= 3
                    ):
                        qid = f"gen_{quiz_id}_{idx}"
                        correct_idx = int(item.get("correct", 0))
                        if not (0 <= correct_idx < len(item["options"])):
                            correct_idx = 0
                        stored = {
                            "id": qid,
                            "category": str(item.get("category") or "Personalized Drill"),
                            "prompt": str(item["prompt"]),
                            "options": [str(o) for o in item["options"][:4]],
                            "correct": correct_idx,
                            "explanation": str(item.get("explanation") or "Natural international English usage."),
                        }
                        stored_items.append(stored)
                        questions.append(
                            QuizQuestion(
                                id=qid,
                                category=stored["category"],
                                prompt=stored["prompt"],
                                options=stored["options"],
                                is_revision=False,
                            )
                        )
                        ai_questions_added += 1
                if stored_items:
                    db.add(
                        GeneratedQuiz(
                            id=quiz_id,
                            user_id=user.id,
                            cefr_level=cefr,
                            questions_json=stored_items,
                        )
                    )
                    db.commit()
        except (ProviderUnavailableError, Exception):
            pass

        needed = max(2, 6 - len(questions))
        bank_pool = list(DAILY_QUIZ_BANK)
        random.shuffle(bank_pool)
        # Ensure at least one listening item stays in the quiz
        listening_items = [q for q in bank_pool if q.get("audio_script")]
        other_items = [q for q in bank_pool if not q.get("audio_script")]
        selected_bank = (listening_items[:1] + other_items)[:needed]
        if ai_questions_added == 0 and len(selected_bank) < 4:
            selected_bank = bank_pool[:4]

        for item in selected_bank:
            questions.append(
                QuizQuestion(
                    id=item["id"],
                    category=item["category"],
                    prompt=item["prompt"],
                    audio_script=item.get("audio_script"),
                    options=item["options"],
                    is_revision=False,
                )
            )

        return QuizGenerateResponse(
            questions=questions,
            revision_count=revision_added,
        )

    def submit_daily_quiz(
        self, db: Session, user: User, payload: QuizSubmitRequest
    ) -> QuizResultResponse:
        bank_map = {item["id"]: item for item in DAILY_QUIZ_BANK}

        # Load any generated quizzes for this user so gen_* IDs grade accurately
        gen_map: Dict[str, Dict[str, Any]] = {}
        recent_generated = list(
            db.scalars(
                select(GeneratedQuiz)
                .where(GeneratedQuiz.user_id == user.id)
                .order_by(GeneratedQuiz.created_at.desc())
                .limit(10)
            )
        )
        for gq in recent_generated:
            for item in gq.questions_json:
                if isinstance(item, dict) and item.get("id"):
                    gen_map[item["id"]] = item

        feedback: List[QuizQuestionFeedback] = []
        correct_count = 0
        used_revision = 0
        categories: List[str] = []

        for qid in payload.question_ids:
            selected = payload.answers.get(qid)
            if qid.startswith("rev_"):
                used_revision += 1
                mid = int(qid.split("_", 1)[1])
                mistake = db.scalar(
                    select(MistakeLog).where(
                        MistakeLog.id == mid, MistakeLog.user_id == user.id
                    )
                )
                if mistake is None:
                    continue
                categories.append(mistake.category)
                is_correct = selected == 0
                if is_correct:
                    correct_count += 1
                apply_spaced_repetition_review(mistake, is_correct)
                feedback.append(
                    QuizQuestionFeedback(
                        id=qid,
                        correct=is_correct,
                        selected_index=selected,
                        correct_index=0,
                        explanation=mistake.explanation or f"Correct form: '{mistake.corrected_text}'",
                    )
                )
            elif qid in bank_map or qid in gen_map:
                item = bank_map.get(qid) or gen_map[qid]
                categories.append(item["category"])
                is_correct = selected == item["correct"]
                if is_correct:
                    correct_count += 1
                elif selected is not None and 0 <= selected < len(item["options"]):
                    record_mistake(
                        db=db,
                        user_id=user.id,
                        source_module="quiz",
                        category=item["category"].lower(),
                        prompt_context=item["prompt"],
                        original_text=item["options"][selected],
                        corrected_text=item["options"][item["correct"]],
                        explanation=item["explanation"],
                    )
                feedback.append(
                    QuizQuestionFeedback(
                        id=qid,
                        correct=is_correct,
                        selected_index=selected,
                        correct_index=item["correct"],
                        explanation=item["explanation"],
                    )
                )

        total = max(1, len(feedback))
        score_pct = int(round((correct_count / total) * 100))

        attempt = QuizAttempt(
            user_id=user.id,
            total_questions=len(feedback),
            correct_count=correct_count,
            score_pct=score_pct,
            categories=list(set(categories)),
            used_revision_items=used_revision,
        )
        db.add(attempt)

        upsert_skill_score(db, user.id, "grammar", score_pct, "measured", f"Quiz score: {score_pct}%")
        upsert_skill_score(db, user.id, "vocabulary", score_pct, "measured", f"Quiz score: {score_pct}%")
        log_study_minutes(db, user, 5, "daily_quiz")
        recalculate_profile_scores(db, user)
        db.commit()
        db.refresh(attempt)

        return QuizResultResponse(
            attempt_id=attempt.id,
            total_questions=attempt.total_questions,
            correct_count=attempt.correct_count,
            score_pct=attempt.score_pct,
            used_revision_items=attempt.used_revision_items,
            feedback=feedback,
            created_at=attempt.created_at,
        )


phase3_service = Phase3Service()

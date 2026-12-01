"""Modular speech, reading, and transcript analyzer with measured metrics and AI coaching."""

from difflib import SequenceMatcher
import re
from typing import Any, Dict, List, Optional, Tuple

from app.services.ai_provider import ProviderUnavailableError, get_ai_provider

FILLER_PATTERNS = [
    "you know",
    "sort of",
    "kind of",
    "so yeah",
    "basically",
    "actually",
    "literally",
    "um",
    "uh",
    "er",
    "ah",
    "like",
]

GRAMMAR_RULES: List[Tuple[re.Pattern[str], str, str]] = [
    (
        re.compile(r"\b(i am agree|i'm agree)\b", re.IGNORECASE),
        "I agree",
        "'Agree' is a verb, so say 'I agree' instead of 'I am agree'.",
    ),
    (
        re.compile(r"\bdiscuss about\b", re.IGNORECASE),
        "discuss",
        "'Discuss' already takes a direct object (e.g., 'discuss the architecture').",
    ),
    (
        re.compile(r"\bexplain me\b", re.IGNORECASE),
        "explain to me",
        "Use 'explain [something] to me' or 'explain to me how...'.",
    ),
    (
        re.compile(r"\breturn back\b", re.IGNORECASE),
        "return",
        "'Return' already means go/come back, so 'back' is redundant.",
    ),
    (
        re.compile(r"\bmore better\b", re.IGNORECASE),
        "much better",
        "Use 'better' or 'much better' instead of double comparative 'more better'.",
    ),
    (
        re.compile(r"\b(they|we|you) was\b", re.IGNORECASE),
        "were",
        "Use plural verb 'were' with 'they', 'we', or 'you'.",
    ),
    (
        re.compile(r"\b(he|she|it) don't\b", re.IGNORECASE),
        "doesn't",
        "Use 'doesn't' with singular third-person subjects.",
    ),
    (
        re.compile(r"\bdid (went|came|saw|made|took|wrote|gave)\b", re.IGNORECASE),
        "did + base verb",
        "After 'did', use the base verb (e.g., 'did go', 'did make').",
    ),
    (
        re.compile(r"\bdatas\b|\binformations\b|\badvices\b", re.IGNORECASE),
        "data / information / advice",
        "These nouns are uncountable in English; avoid adding '-s'.",
    ),
]

WORD_SELECTION_RULES: List[Tuple[re.Pattern[str], str, str]] = [
    (
        re.compile(r"\b(very good|really good)\b", re.IGNORECASE),
        "effective / reliable / well-structured",
        "Use specific adjectives instead of 'very good' for stronger professional clarity.",
    ),
    (
        re.compile(r"\b(very big|really big)\b", re.IGNORECASE),
        "significant / large-scale / substantial",
        "Replace 'very big' with precise scale words in technical communication.",
    ),
    (
        re.compile(r"\b(thing|things|stuff)\b", re.IGNORECASE),
        "component / mechanism / metric / requirement",
        "Name the exact technical artifact instead of vague 'thing' or 'stuff'.",
    ),
    (
        re.compile(r"\bdo a mistake\b", re.IGNORECASE),
        "make a mistake",
        "Natural English collocation is 'make a mistake', not 'do a mistake'.",
    ),
    (
        re.compile(r"\btell me that\b", re.IGNORECASE),
        "explained / noted / pointed out",
        "Use stronger reporting verbs in interviews and team updates.",
    ),
    (
        re.compile(r"\ba lot of\b", re.IGNORECASE),
        "numerous / substantial / frequent",
        "More concise quantifiers elevate professional vocabulary.",
    ),
]


def _tokenize_words(text: str) -> List[str]:
    return re.findall(r"[a-zA-Z0-9']+", text.lower())


def detect_fillers(transcript: str) -> Dict[str, int]:
    lowered = transcript.lower()
    counts: Dict[str, int] = {}
    for phrase in FILLER_PATTERNS:
        pattern = re.compile(rf"\b{re.escape(phrase)}\b")
        matches = pattern.findall(lowered)
        if matches:
            counts[phrase] = len(matches)
    return counts


def detect_rule_grammar_issues(transcript: str) -> List[Dict[str, str]]:
    issues: List[Dict[str, str]] = []
    for pattern, suggestion, explanation in GRAMMAR_RULES:
        match = pattern.search(transcript)
        if match:
            issues.append(
                {
                    "original": match.group(0),
                    "correction": suggestion,
                    "explanation": explanation,
                }
            )
    return issues


def detect_word_selection_issues(transcript: str) -> List[Dict[str, str]]:
    issues: List[Dict[str, str]] = []
    for pattern, suggestion, explanation in WORD_SELECTION_RULES:
        match = pattern.search(transcript)
        if match:
            issues.append(
                {
                    "weak_phrase": match.group(0),
                    "suggested_words": suggestion,
                    "reason": explanation,
                }
            )
    return issues


def compute_measured_speech_metrics(
    transcript: str,
    duration_seconds: float,
    hesitation_events: int = 0,
    pause_duration_seconds: float = 0.0,
) -> Dict[str, Any]:
    words = _tokenize_words(transcript)
    word_count = len(words)
    safe_duration = max(duration_seconds, 1.0) if word_count > 0 else max(duration_seconds, 0.0)
    wpm = round((word_count / safe_duration) * 60.0, 1) if safe_duration > 0 and word_count > 0 else 0.0
    filler_breakdown = detect_fillers(transcript)
    filler_count = sum(filler_breakdown.values())
    unique_words = set(words)
    vocab_diversity = round(len(unique_words) / word_count, 2) if word_count > 0 else 0.0

    # Derive measurable fluency indicator from pace (ideal 115-155 WPM), filler ratio, and hesitations
    if word_count == 0:
        fluency_score = 0
    else:
        pace_penalty = 0
        if wpm < 95:
            pace_penalty = min(22, int((95 - wpm) * 0.45))
        elif wpm > 175:
            pace_penalty = min(15, int((wpm - 175) * 0.3))
        filler_ratio = filler_count / max(1, word_count)
        filler_penalty = min(25, int(filler_ratio * 180))
        hesitation_penalty = min(20, hesitation_events * 3)
        fluency_score = max(25, min(98, 92 - pace_penalty - filler_penalty - hesitation_penalty))

    return {
        "word_count": word_count,
        "duration_seconds": round(duration_seconds, 1),
        "wpm": wpm,
        "filler_count": filler_count,
        "filler_breakdown": filler_breakdown,
        "hesitation_events": max(0, hesitation_events),
        "pause_duration_seconds": round(max(0.0, pause_duration_seconds), 1),
        "vocabulary_diversity": vocab_diversity,
        "fluency_score": fluency_score,
    }


def compute_reading_accuracy(reference_text: str, spoken_transcript: str) -> Dict[str, Any]:
    ref_words = _tokenize_words(reference_text)
    spoken_words = _tokenize_words(spoken_transcript)
    if not ref_words or not spoken_words:
        return {"accuracy_pct": 0, "missed_words": ref_words[:8]}

    matcher = SequenceMatcher(None, ref_words, spoken_words)
    accuracy_pct = int(round(matcher.ratio() * 100))

    spoken_set = set(spoken_words)
    missed = []
    for word in ref_words:
        if len(word) >= 6 and word not in spoken_set and word not in missed:
            missed.append(word)
        if len(missed) >= 8:
            break
    return {"accuracy_pct": accuracy_pct, "missed_words": missed}


async def analyze_speaking_response(
    prompt_text: str,
    transcript: str,
    duration_seconds: float,
    hesitation_events: int = 0,
    pause_duration_seconds: float = 0.0,
    preferred_provider: Optional[str] = None,
    technical_context: str = "Software Engineering / AI-ML",
) -> Dict[str, Any]:
    metrics = compute_measured_speech_metrics(
        transcript=transcript,
        duration_seconds=duration_seconds,
        hesitation_events=hesitation_events,
        pause_duration_seconds=pause_duration_seconds,
    )
    rule_issues = detect_rule_grammar_issues(transcript)
    word_selection_feedback = detect_word_selection_issues(transcript)

    corrected_answer = transcript.strip()
    stronger_alternatives: List[str] = []
    ai_notes: List[str] = []
    grammar_feedback = list(rule_issues)

    provider = get_ai_provider(preferred=preferred_provider)
    try:
        ai_result = await provider.generate_json(
            system_prompt=(
                "You are FluencyOS, a concise, practical English & technical communication coach. "
                "Prefer natural international English. Evaluate the learner's spoken transcript."
            ),
            prompt=(
                f"Context: {technical_context}\n"
                f"Prompt: {prompt_text}\n"
                f"Learner Transcript: {transcript}\n"
                f"Measured Metrics: {metrics['word_count']} words, {metrics['wpm']} WPM, "
                f"{metrics['filler_count']} fillers.\n\n"
                "Return JSON with keys:\n"
                "- corrected_answer (string, preserving meaning with clean grammar)\n"
                "- grammar_issues (list of {original, correction, explanation}, max 4)\n"
                "- word_selection_issues (list of {weak_phrase, suggested_words, reason}, max 3 — evaluate whether the learner used proper, natural words or vague/awkward phrasing)\n"
                "- stronger_alternatives (list of 2 concise, natural ways to express the answer)\n"
                "- coaching_tips (list of 2 actionable improvements)"
            ),
        )
        if isinstance(ai_result.get("corrected_answer"), str) and ai_result["corrected_answer"].strip():
            corrected_answer = ai_result["corrected_answer"].strip()
        if isinstance(ai_result.get("grammar_issues"), list):
            for item in ai_result["grammar_issues"][:4]:
                if isinstance(item, dict) and item.get("original") and item.get("correction"):
                    grammar_feedback.append(
                        {
                            "original": str(item["original"]),
                            "correction": str(item["correction"]),
                            "explanation": str(item.get("explanation", "AI grammar suggestion")),
                        }
                    )
        if isinstance(ai_result.get("word_selection_issues"), list):
            for item in ai_result["word_selection_issues"][:3]:
                if isinstance(item, dict) and item.get("weak_phrase") and item.get("suggested_words"):
                    word_selection_feedback.append(
                        {
                            "weak_phrase": str(item["weak_phrase"]),
                            "suggested_words": str(item["suggested_words"]),
                            "reason": str(item.get("reason", "More natural or precise word selection")),
                        }
                    )
        if isinstance(ai_result.get("stronger_alternatives"), list):
            stronger_alternatives = [str(s) for s in ai_result["stronger_alternatives"][:3] if s]
        if isinstance(ai_result.get("coaching_tips"), list):
            ai_notes = [str(s) for s in ai_result["coaching_tips"][:3] if s]
    except (ProviderUnavailableError, Exception):
        # Deterministic coaching fallback when AI key / local Ollama is not running
        if metrics["filler_count"] > 0:
            top_fillers = ", ".join(metrics["filler_breakdown"].keys())
            ai_notes.append(
                f"Replace filler words ({top_fillers}) with a brief silent pause while organizing your next point."
            )
        if metrics["wpm"] > 0 and metrics["wpm"] < 110:
            ai_notes.append(
                "Speaking pace is slightly slow; aim for 125–145 WPM by linking short clauses with 'because', 'which', or 'so that'."
            )
        elif metrics["wpm"] > 165:
            ai_notes.append(
                "Speaking pace is fast; pause for half a second after key technical terms so interviewers can absorb them."
            )
        if metrics["word_count"] < 35:
            ai_notes.append(
                "Expand your answer using Situation → Action → Measurable Outcome or Problem → Trade-off → Complexity."
            )
        if not ai_notes:
            ai_notes.append(
                "Clear pacing and structure. Next, sharpen precision by naming concrete trade-offs or complexity bounds."
            )
        if transcript.strip():
            stronger_alternatives = [
                f"Structured framing: 'To solve this, I chose [approach] because it balances [trade-off], reducing [metric].'",
                f"Concise executive summary: 'The core idea is [concept]; in practice, this improved [outcome].'",
            ]

    return {
        **metrics,
        "corrected_answer": corrected_answer,
        "grammar_feedback": grammar_feedback[:5],
        "word_selection_feedback": word_selection_feedback[:4],
        "stronger_alternatives": stronger_alternatives,
        "coaching_tips": ai_notes,
    }

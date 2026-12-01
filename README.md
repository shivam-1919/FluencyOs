# FluencyOS

Personalized AI English communication and technical interview coach built for Computer Science / AI-ML learners aiming for natural international English fluency and strong software/AI interview delivery.

## Architecture Overview

- **Frontend (`frontend/`)**: React + Vite + Tailwind CSS + Recharts + Lucide Icons
  - Desktop left sidebar + mobile bottom navigation + all-modules drawer
  - Premium dark theme (`#090D18` background, `#151E30` cards, `#60A5FA` primary blue, `#A78BFA` purple, `#4ADE80` success, `#FBBF24` warning)
  - Modular browser speech recording & TTS utilities ([`speech.js`](file:///d:/FleuncyOs/frontend/src/utils/speech.js), [`VoiceRecorderBox.jsx`](file:///d:/FleuncyOs/frontend/src/components/speech/VoiceRecorderBox.jsx))
  - Local webcam preview & recording in AI Interview Studio (`navigator.mediaDevices.getUserMedia`)
- **Backend (`backend/`)**: Modular Python FastAPI + SQLAlchemy 2.0
  - `app/core/config.py` & `security.py`: Environment settings, `bcrypt` hashing, and `PyJWT` Bearer auth
  - `app/services/ai_provider.py`: Replaceable `AIProvider` abstraction (`GeminiProvider` via `google-genai`, `OllamaProvider` via HTTP, and `AutoAIProvider`) with deterministic coaching fallbacks when offline or unconfigured
  - `app/services/speech_analyzer.py`: Measurable speech metrics (`WPM`, `word_count`, `filler_count`, `hesitation_events`, `vocabulary_diversity`) + rule/AI grammar coaching
  - `app/services/adaptive_engine.py`: Spaced-repetition mistake engine & dynamic daily task generator
- **Database**: SQLite default (`DATABASE_URL=sqlite:///./fluencyos.db`), PostgreSQL/Supabase-compatible via `DATABASE_URL`.

## All 12 Implemented Modules

1. **Dashboard (`/`)**: Live tasks, streaks, study minutes, separate General English & Interview Readiness scores, Actual vs. Sample Preview mode, adaptive recommendations.
2. **Initial Assessment (`/assessment`)**: Grammar, vocabulary, reading, listening, speaking, and pronunciation baseline with CEFR placement (`A1`–`C2`).
3. **Reading Studio (`/reading`)**: Level-calibrated passages, audio listen, microphone read-aloud, WPM, pauses, and difficult-word pronunciation tips.
4. **Speaking Studio (`/speaking`)**: Daily speaking prompts, recording, live transcription, filler & hesitation tracking, grammar fixes, and stronger alternatives.
5. **AI Conversation (`/conversation`)**: Multi-turn context partner (`everyday`, `social`, `professional`, `opinion`) with post-conversation feedback.
6. **AI Interview Studio (`/interview`)**: Webcam preview/recording + spoken AI questions across `HR`, `Technical`, `Behavioral`, `Project-Based`, and `Pressure` modes with custom JD support and probing follow-ups.
7. **Interview Evaluation (`/evaluation`)**: Per-answer & overall interview history separating measured metrics from labeled `[Estimate]` scores, plus corrected & stronger answers.
8. **Video Learning (`/videos`)**: Official YouTube embeds, key subtitles, extracted vocabulary, comprehension quiz, and spoken summary analysis.
9. **Daily Quiz (`/quiz`)**: Multi-skill drills with automatic spaced-repetition revision of past mistakes.
10. **Adaptive Learning Engine**: Cross-module weakness analysis and next-day task generation.
11. **Progress Analytics (`/analytics`)**: Daily/weekly/monthly Recharts reports and searchable personal mistake history.
12. **Vocal Exercises (`/vocal`)**: Independent breathing, humming, lip trills, articulation, tongue twisters, and pacing warm-ups with timers.

## Quick Start (Windows 11)

### 1. Environment Setup

Copy `.env.example` to `.env` in `d:\FleuncyOs\.env` and optionally add `GEMINI_API_KEY` (or switch `AI_PROVIDER=ollama` for local Ollama):

```powershell
Copy-Item .env.example .env
```

### 2. One-Command Launcher (Optional)

```powershell
.\start-fluencyos.ps1
```

### 3. Manual Terminal Setup

**Backend (FastAPI):**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

> Note for Windows 11 Application Control environments: if installing SQLAlchemy from scratch, keep `SQLAlchemy>=2.0.36,<2.1.0` with `DISABLE_SQLALCHEMY_CEXT=1` so pure-Python mode is used without unsigned `.pyd` extensions.

**Frontend (React + Vite):**

```powershell
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Running Tests & Production Build

```powershell
# Backend end-to-end test suite
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v

# Frontend production bundle
cd ..\frontend
npm run build
```

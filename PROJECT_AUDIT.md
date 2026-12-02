# FluencyOS — Codebase Audit & Prioritized Improvement Plan (`PROJECT_AUDIT.md`)

**Audit Date:** 2026-12-02  
**Scope:** Full-stack codebase inspection (no application source code modified during Phase 1).  
**Baseline Verification:** Backend unit suite (`python -m unittest discover -s tests -v`) ran `test_complete_learning_journey` -> `1 test, OK (4.369s)`. Note: only 1 monolithic backend SQLite test exists; zero automated frontend tests exist.

---

## 1. Existing Architecture

### 1.1 Tech Stack Verified in Repository
- **Frontend (`frontend/`):** React `19.0.0`, Vite `7.3.8` (`@rollup/wasm-node` override for Windows WDAC), Tailwind CSS `3.4.17`, React Router `7.1.5`, Recharts `2.15.1`, Lucide icons `0.475.0`, MediaPipe `@mediapipe/tasks-vision` `1.2.3`, Capacitor `9.0.0` (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`), PWA (`manifest.webmanifest`, `sw.js`).
- **Backend (`backend/`):** FastAPI `0.165.0`, Uvicorn `0.55.0`, SQLAlchemy `2.0.58`, Pydantic `2.14.4` / `pydantic-settings` `2.16.3`, PyJWT `2.15.1`, `bcrypt` `5.0.0`, `google-genai` `3.6.1`, `httpx` `0.29.0`, `psycopg` `3.3.9` (+ `psycopg-binary` `3.3.9` for Linux Docker), `pg8000` `1.31.7` (pure-Python SSL fallback for Windows WDAC DLL blocks).
- **Database:** Supabase PostgreSQL (Session Pooler over SSL) via SQLAlchemy `create_engine` + `Base.metadata.create_all`; SQLite default when `DATABASE_URL` is unset.
- **Deployment & CI:** Root `Dockerfile` + `render.yaml` (`region: oregon`), `frontend/vercel.json` + `frontend/public/_redirects`, `.github/workflows/android-apk.yml` (Node 24, JDK 21, Gradle `assembleDebug`).
- **Design Reference:** Stitch project `projects/10833470118976328510` (`FluencyOS Design System Redesign`) with 4 screens (`Dashboard` Desktop/Mobile, `Interview Studio` Desktop/Mobile) and canonical token spec (`#090D18`, `#0C1220`, `#151E30`, `#1B263B`, `#60A5FA`, `#A78BFA`, `#4ADE80`, `#FBBF24`, `#F8FAFC`, `#94A3B8`, `Inter`, `JetBrains Mono`).

---

## 2. Existing Modules & Verification Status

| Route | Frontend Page | Backend Router / Service | Verified Status |
| :--- | :--- | :--- | :--- |
| `/` | `DashboardPage.jsx` | `/api/v1/dashboard` (`dashboard_service.py`) | **Working**, but UI palette drifted from `#090D18` spec and guest preview mode vs empty actual state needs clearer visual hierarchy matching Stitch. |
| `/auth` | `AuthPage.jsx` | `/api/v1/auth` (`auth_service.py`) | **Working**, lacks rate limiting; `AuthContext.jsx` logs users out on transient `5xx`/timeout errors instead of only `401`. |
| `/assessment` | `AssessmentPage.jsx` | `/api/v1/assessment` (`phase3_service.py`) | **Working** (grammar/vocab/reading/speaking MCQ + audio), updates CEFR & skill scores. |
| `/reading` | `ReadingPage.jsx` | `/api/v1/reading` (`phase3_service.py`) | **Working**, measures WPM & reading accuracy via `SequenceMatcher`, logs missed words to `MistakeLog`. |
| `/speaking` | `SpeakingPage.jsx` | `/api/v1/speaking` (`phase4_5_6_service.py`, `speech_analyzer.py`) | **Working** with rule-based + AI analysis; `VoiceRecorderBox` relies on browser `SpeechRecognition` with `/api/v1/speech/transcribe` fallback; silent AI fallback hides provider failures. |
| `/conversation` | `ConversationPage.jsx` | `/api/v1/conversation` (`phase4_5_6_service.py`) | **Working** text/voice-recorder turn loop + end-of-session feedback report; `fetchConversationHistory` swallows errors silently; uses robotic browser `speechSynthesis`. |
| `/interview` | `InterviewStudioPage.jsx`, `InterviewerAvatar.jsx` | `/api/v1/interview/live-ws` (`interview.py`) | **Partially Verified / Fragile:** WebSocket bridge (`gemini-3.8-live` -> `gemini-3.1-flash-live-preview` verified live against Gemini API), synchronous `AudioContext` unlock added, text fallback added. Still uses `ScriptProcessorNode`, lacks WS reconnect/heartbeat/max-timeout, ignores `client_to_gemini` exceptions, and AI orb/theme drifted from `#090D18`. |
| `/evaluation` | `EvaluationPage.jsx` | `/api/v1/interview/*` (`phase4_5_6_service.py`) | **Working** strict rubric, timestamped transcript, hesitation timeline, and vision report; lacks explicit **Measured vs. Estimated** confidence labels, per-dimension breakdown (`Completeness`, `Reasoning`, `Structure`), and `fetch` error states. |
| `/videos` | `VideosPage.jsx` | `/api/v1/videos` (`phase8_service.py`) | **Working** (10 curated YouTube clips + custom YouTube URL input); lacks `.catch()` error state in `useEffect` and loading skeleton. |
| `/quiz` | `QuizPage.jsx` | `/api/v1/quiz` (`phase3_service.py`) | **Working**, pulls due `MistakeLog` spaced-repetition items; `MistakeLog` updates SM-2-like intervals cleanly. |
| `/analytics` | `AnalyticsPage.jsx` | `/api/v1/analytics` (`phase8_service.py`) | **Working** daily/weekly/monthly trends & searchable mistakes; `AnalyticsPage.jsx` lacks `.catch()` error state and error UI on `handleToggleMastered`. |
| `/vocal` | `VocalPage.jsx` | `/api/v1/vocal` (`phase8_service.py`) | **Working**, strictly isolated from General English and Interview Readiness scores; lacks `.catch()` error state and loading state. |
| `/profile` | `ProfilePage.jsx` | `/api/v1/profile` | **Working** persisted profile & provider preference (`gemini`, `groq`, `ollama`, `auto`). |

---

## 3. Detailed Findings

### 3.1 Broken, Dead, or Suspicious Code
1. **Dead Unfiltered DB Query in Adaptive Engine (`backend/app/services/adaptive_engine.py#L167-L177`):**
   - `stuck_interview = db.scalar(select(InterviewAnswer).join(MistakeLog, MistakeLog.id == -1, isouter=True))` executes an unfiltered table scan without `user_id` scoping and discards the result (`_ = stuck_interview`). Because of this, interview hesitation patterns never feed back into adaptive next-day task generation.
2. **Design System Drift (`frontend/src/index.css`, `AppShell.jsx`, `DashboardPage.jsx`, `EvaluationPage.jsx`, `InterviewerAvatar.jsx`):**
   - Recent styling switched tokens to `#070614`, `#110F24`, `#7C3AED`, and `Plus Jakarta Sans`, violating the strict FluencyOS palette (`#090D18`, `#0C1220`, `#151E30`, `#1B263B`, `#60A5FA`, `#A78BFA`, `Inter` + `JetBrains Mono`) reflected in Stitch `projects/10833470118976328510`.
3. **Aggressive Token Eviction in `AuthContext.jsx` (`frontend/src/context/AuthContext.jsx#L23-L29`):**
   - `hydrateUser()` deletes the stored JWT (`setStoredToken(null)`) inside an unfiltered `catch`. Any transient Render cold start (`502`/`503`) or offline moment logs the user out instead of preserving the token when `err.status !== 401`.
4. **Silent Swallowed WebSocket & Fetch Errors:**
   - `interview.py#L307-L308` catches `Exception` inside `client_to_gemini()` without logging or reporting stream failure reasons.
   - `VideosPage.jsx`, `AnalyticsPage.jsx`, `VocalPage.jsx`, and `ConversationPage.jsx` omit `.catch()` error states on initial `useEffect` fetches and/or submit actions.
5. **Inaccurate Health Endpoint Label (`backend/app/api/v1/endpoints/health.py#L31`):**
   - Hardcodes `"persistence": "SQLite (PostgreSQL/Supabase-compatible)"` even when active dialect is `postgresql`.
6. **`speech.py` Bypasses Provider Abstraction (`backend/app/api/v1/endpoints/speech.py#L26`):**
   - Instantiates `GeminiProvider` directly without surfacing geo-block/rate-limit diagnostics clearly.

### 3.2 Real-Time Interview & Audio Pipeline Risks
1. **Legacy `ScriptProcessorNode` (`InterviewStudioPage.jsx#L264`):** Deprecated Web Audio node running on the main UI thread alongside MediaPipe Face Landmarker (`~8 FPS`), risking audio dropouts on 8 GB Windows laptops and mid-range Android phones. Should support `AudioWorkletNode` with `ScriptProcessorNode` fallback cleanly.
2. **No WebSocket Heartbeat or Idle Timeout (`interview.py`):** Long silent pauses or Render proxy idle timeouts (`~5 min` or network switch) can drop the WebSocket without automatic reconnect or clean user warning/save.
3. **Duplicate Audio Playback Guard Needed (`liveAudio.js`):** If `nextTime` lags behind `ctx.currentTime` or stale chunks arrive after `interrupted`, audio scheduling needs turn-generation IDs or tighter jitter handling.
4. **Honest Capability Boundaries:** Webcam JPEGs (`320x180` every `3s`) are forwarded to `live_session`, but `finalize_live_turns` scores strictly from transcribed turns + speech measurements + MediaPipe orientation telemetry. UI/reports must not claim server-side visual comprehension.

### 3.3 MediaPipe Face & Eye-Contact Tracking Concerns (`frontend/src/utils/faceTracker.js`)
1. **External CDN Dependency:** `WASM_BASE` (`cdn.jsdelivr.net`) and `MODEL_URL` (`storage.googleapis.com`) require internet connectivity on every cold start and may fail in restricted networks or offline PWA states.
2. **Orientation Proxy vs. True Eye Gaze:** `lookingAtCamera` uses nose/cheek landmark ratios (`horizSym`, `vertRatio`) and `eyeLook*` blendshapes (`< 0.45`). Results are **estimates**, not calibrated pupil tracking, and can degrade in low lighting.
3. **Device Load on 8 GB Laptops & Mid-Range Android:** Fixed `125ms` (`8 FPS`) `setInterval` does not skip frames if `detectForVideo` takes `> 80ms` or when the tab loses visibility (`document.hidden`), risking frame backlog and UI stutter.
4. **Duplicate Timestamp Risk:** Calling `detectForVideo(video, performance.now())` too rapidly or across paused video frames must ensure strictly monotonic integer timestamps (`Math.floor`).

### 3.4 Security & Auth Concerns
1. **Production Guard Condition (`config.py#L50-L59`):** `validate_production_settings()` only triggers if `APP_ENV=production` is explicitly set (default is `development`).
2. **No Auth Rate Limiting:** `/api/v1/auth/login` and `/api/v1/auth/register` have no brute-force / rate-limit guard.
3. **Audio Transcription & Error Leakage (`interview.py`, `ai_provider.py`):** Raw SDK exception strings sent directly to client WebSocket (`f"Unable to connect...: {raw_err}"`) should be sanitized while keeping actionable diagnostics.

### 3.5 Database & Migration Concerns
1. **Startup Latency & Lack of Migrations (`main.py#L28-L39`):** Calling `Base.metadata.create_all(bind=engine)` and `inspect(engine)` over Supabase's remote `ap-southeast-2` pooler adds ~2–5 seconds to every app/worker startup and cannot safely handle column alterations (`_ensure_additive_columns()` uses SQLite-oriented `TEXT` DDL).
2. **Missing Composite Indexes:** `DailyTaskItem(user_id, task_date)`, `StudyLog(user_id, log_date)`, `MistakeLog(user_id, mastered, next_review_at)`, and `InterviewSession(user_id, status)` lack composite indexes for 100+ concurrent user scale.
3. **Sync Session Blocking in Async WS (`interview.py#L116-L422`):** `live_interview_ws` opens a synchronous SQLAlchemy `SessionLocal()` across the entire async WebSocket call lifetime; on PostgreSQL this holds a pooled connection idle during the entire interview call (`10–20 min`), which can exhaust Supabase Session Pooler connection limits under concurrent users!

### 3.6 Performance & Frontend Bundle Concerns
1. **Eager Route Imports (`frontend/src/App.jsx`):** All 14 pages plus `recharts` (`417 kB`) and `@mediapipe/tasks-vision` are bundled eagerly (`index-*.js` exceeded `516 kB`), slowing initial load and memory usage on mobile/8 GB laptops.
2. **No Frontend Automated Tests:** Zero Vitest/React Testing Library or Playwright checks exist.

### 3.7 Deployment Risks
1. **Render Free Cold Starts & Region Lock:** Render EU/Frankfurt triggers Gemini `User location is not supported for API use`; `render.yaml` (`region: oregon`) addresses Blueprint deploys, while Render Free 15-minute sleep requires clear client retry/waking UI.
2. **Untracked CRLF Working-Tree Noise:** `frontend/public/_redirects`, `frontend/public/sw.js`, and `frontend/vercel.json` currently have unstaged trailing newline diffs locally.

---

## 4. Prioritized Improvement Roadmap (Phases 2–10)

- **Phase 2 — Critical Bug Fixes, Security & DB Connection Hygiene:**
  - Fix WebSocket DB connection hold in `interview.py` (close DB session after initial read, reopen cleanly on finalization so pooler connections aren't pinned during live calls).
  - Fix dead unfiltered query in `adaptive_engine.py` (`stuck_interview` join) and filter by `InterviewSession.user_id`.
  - Fix `AuthContext.jsx` to only clear JWT on `401`, fix `health.py` persistence label, add auth rate limiting, and sanitize WS error payloads.
  - Clean up unstaged CRLF noise and add user-isolation & auth/DB tests.
- **Phase 3 — Strict Design System Restoration & Shared UI Components (Stitch Reference):**
  - Restore exact `#090D18` / `#0C1220` / `#151E30` / `#1B263B` / `#60A5FA` / `#A78BFA` tokens, `Inter` + `JetBrains Mono` typography (`tabular-nums`), and align Dashboard, AppShell, and Interview Studio with Stitch `projects/10833470118976328510`.
  - Add consistent loading, empty, and error states across all 12 modules (`VideosPage`, `AnalyticsPage`, `VocalPage`, `ConversationPage`, etc.) and implement `React.lazy()` route code-splitting in `App.jsx`.
- **Phase 4 — Interview WebSocket, Audio Engine & Gemini Live Reliability:**
  - Upgrade audio capture (`AudioWorkletNode` + fallback), monotonic AudioContext clock/turn IDs (no duplicate playback), WebSocket heartbeat ping/pong + clean disconnect/reconnect, session timeout safety, and explicit state badges (`Connecting`, `AI Speaking`, `Listening`, `Processing`, `Reconnecting`).
- **Phase 5 — MediaPipe Performance, Evaluation Strictness & Speech Analysis:**
  - Add adaptive MediaPipe frame pacing (auto-throttle under CPU load, pause when tab hidden, monotonic timestamps, low-light confidence feedback, explicit "Estimate" labeling).
  - Separate **Technical Correctness** (`Accuracy`, `Conceptual`, `Completeness`, `Reasoning`, `Relevance`) and **Communication Quality** (`Fluency`, `Grammar`, `Vocabulary`, `Clarity`, `Structure`, `Conciseness`, `Delivery`) with transcript evidence, confidence notes, and **AI vs. Measured** separation in Speaking & Evaluation.
- **Phase 6 — Adaptive Learning Engine:**
  - Connect real `InterviewAnswer` hesitation/weakness signals + `MistakeLog` spaced-repetition progression to difficulty scaling and non-repeating daily task generation, verifying Vocal isolation.
- **Phase 7 — AI Conversation & Reading/Quiz/Video Modules:**
  - Enhance AI coach flow (natural dialogue first, structured post-session feedback + vocab card extraction), Reading difficulty selector, and Quiz/Video UX polish.
- **Phase 8 — Analytics & Database Hardening:**
  - Add DB indexes, full analytics trends (`CEFR progression`, hesitation reduction, reading speed, vocabulary growth), and graceful sparse-data states.
- **Phase 9 — PWA, Android Capacitor & Deployment Polish:**
  - Verify Capacitor permissions, offline PWA fallback caching strategy, and APK build ergonomics.
- **Phase 10 — Full Regression Suite & Documentation:**
  - Expand automated backend + frontend test coverage across all modules and document verified setup/runbook.

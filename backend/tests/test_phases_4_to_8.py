import os
import tempfile
import unittest
from unittest.mock import AsyncMock, patch

from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker


class Phases4To8RegressionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp_db = os.path.join(tempfile.gettempdir(), "fluencyos_phases4_8_test.db")
        if os.path.exists(cls.tmp_db):
            os.remove(cls.tmp_db)

        os.environ["DATABASE_URL"] = f"sqlite:///{cls.tmp_db}"
        os.environ["GEMINI_API_KEY"] = ""
        os.environ["AI_PROVIDER"] = "gemini"

        from app.core.config import get_settings

        get_settings.cache_clear()

        import app.db.session as db_session
        from app.db.base import Base
        import app.models  # noqa: F401

        cls.test_engine = create_engine(
            os.environ["DATABASE_URL"], connect_args={"check_same_thread": False}
        )
        cls.TestSessionLocal = sessionmaker(
            autocommit=False, autoflush=False, bind=cls.test_engine
        )
        db_session.engine = cls.test_engine
        db_session.SessionLocal = cls.TestSessionLocal
        Base.metadata.create_all(bind=cls.test_engine)

        from fastapi.testclient import TestClient
        from app.main import app

        cls.app = app
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls) -> None:
        from app.api.v1.endpoints.auth import _auth_attempts

        _auth_attempts.clear()
        cls.test_engine.dispose()
        if os.path.exists(cls.tmp_db):
            os.remove(cls.tmp_db)

    def _register_and_headers(self, email: str, name: str):
        from app.api.v1.endpoints.auth import _auth_attempts

        _auth_attempts.clear()
        res = self.client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "full_name": name,
                "password": "StrongPassword123!",
                "daily_goal_minutes": 30,
            },
        )
        self.assertEqual(res.status_code, 201)
        token = res.json()["access_token"]
        return token, {"Authorization": f"Bearer {token}"}

    def test_composite_indexes_created_by_metadata(self) -> None:
        inspector = inspect(self.test_engine)
        daily_idx = {i["name"] for i in inspector.get_indexes("daily_tasks")}
        study_idx = {i["name"] for i in inspector.get_indexes("study_logs")}
        mistake_idx = {i["name"] for i in inspector.get_indexes("mistake_logs")}
        iv_idx = {i["name"] for i in inspector.get_indexes("interview_sessions")}

        self.assertIn("ix_daily_tasks_user_date", daily_idx)
        self.assertIn("ix_study_logs_user_date", study_idx)
        self.assertIn("ix_mistake_logs_user_mastered_review", mistake_idx)
        self.assertIn("ix_interview_sessions_user_status", iv_idx)

    def test_live_ws_rejects_completed_session(self) -> None:
        token, headers = self._register_and_headers("ws_done@example.com", "WS Done")
        start = self.client.post(
            "/api/v1/interview/start",
            headers=headers,
            json={
                "title": "Completed Guard Test",
                "interview_type": "Technical",
                "job_description": "Backend API design",
                "focus_topics": ["Python", "SQL"],
            },
        )
        self.assertEqual(start.status_code, 201)
        sid = start.json()["session_id"]

        finish = self.client.post(f"/api/v1/interview/{sid}/finish", headers=headers)
        self.assertEqual(finish.status_code, 200)

        from app.core.config import get_settings

        try:
            with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key-for-ws-guard"}):
                get_settings.cache_clear()
                with self.client.websocket_connect(
                    f"/api/v1/interview/live-ws?session_id={sid}&token={token}"
                ) as ws:
                    msg = ws.receive_json()
                    self.assertEqual(msg["type"], "error")
                    self.assertIn("already completed", msg["message"].lower())
        finally:
            get_settings.cache_clear()

    def test_strict_evaluation_separates_technical_and_communication_with_confidence_note(self) -> None:
        import asyncio
        from app.models.learning import InterviewSession
        from app.services.phase4_5_6_service import phase456_service

        session = InterviewSession(
            id="eval-sep-test",
            user_id=1,
            title="System Design Mock",
            interview_type="Technical",
            job_description="Cache invalidation",
            focus_topics=["Caching", "Latency"],
        )

        # Deterministic fallback when AI key is unset: "I don't know"
        weak_eval = asyncio.run(
            phase456_service._evaluate_interview_turn_strict(
                session=session,
                question_text="How do you handle cache stampedes?",
                transcript="Um I honestly don't know how to prevent that.",
                duration_seconds=8.0,
                hesitation_events=2,
                pause_duration_seconds=3.0,
            )
        )
        weak_metrics = weak_eval["metrics_json"]
        self.assertFalse(weak_metrics["ai_graded"])
        self.assertIn("heuristic", weak_metrics["confidence_note"].lower())
        self.assertLessEqual(weak_metrics["technical_breakdown"]["accuracy"], 25)
        self.assertIn("technical_breakdown", weak_metrics)
        self.assertIn("communication_breakdown", weak_metrics)

        # Mocked AI evaluation where technical answer is strong but communication is rough
        fake_provider = AsyncMock()
        fake_provider.generate_json = AsyncMock(
            return_value={
                "technical_correctness": 86,
                "conceptual_understanding": 88,
                "completeness": 82,
                "problem_solving_reasoning": 85,
                "relevance": 90,
                "clarity": 48,
                "structure": 44,
                "conciseness": 42,
                "grammar_score": 45,
                "word_selection_score": 46,
                "verdict": "Hire",
                "why_this_score": "Correct single-flight mutex and stale-while-revalidate design, though phrasing was fragmented.",
                "word_selection_issues": [],
                "grammar_issues": [],
                "what_you_should_have_spoken": "Use request coalescing with a per-key lease and bounded jittered TTLs.",
                "improvements": ["Use signposting before listing trade-offs"],
            }
        )
        with patch("app.services.phase4_5_6_service.get_ai_provider", return_value=fake_provider):
            split_eval = asyncio.run(
                phase456_service._evaluate_interview_turn_strict(
                    session=session,
                    question_text="How do you handle cache stampedes?",
                    transcript="We add request coalescing mutex lock and jitter TTL so p99 latency stays 12 ms because backend DB load drops 80 percent.",
                    duration_seconds=14.0,
                    hesitation_events=1,
                    pause_duration_seconds=1.2,
                )
            )
        split_metrics = split_eval["metrics_json"]
        self.assertTrue(split_metrics["ai_graded"])
        self.assertEqual(split_metrics["technical_breakdown"]["accuracy"], 86)
        self.assertLess(split_metrics["communication_breakdown"]["clarity"], 55)
        self.assertGreaterEqual(
            split_metrics["technical_breakdown"]["problem_solving_reasoning"], 80
        )
        self.assertLess(split_metrics["communication_breakdown"]["structure"], 50)

    def test_reading_level_selector_and_adaptive_dedup_and_vocal_isolation(self) -> None:
        _, headers = self._register_and_headers("learn_flow@example.com", "Learner Flow")

        res_a2 = self.client.get("/api/v1/reading/passage?level=A2", headers=headers)
        self.assertEqual(res_a2.status_code, 200)
        self.assertEqual(res_a2.json()["cefr_level"], "A2")

        res_c1 = self.client.get("/api/v1/reading/passage?level=C1", headers=headers)
        self.assertEqual(res_c1.status_code, 200)
        self.assertEqual(res_c1.json()["cefr_level"], "C1")

        # Generate adaptive plan twice on the same day -> second call must not duplicate today's tasks
        p1 = self.client.post("/api/v1/adaptive/generate-plan", headers=headers)
        self.assertEqual(p1.status_code, 200)
        p2 = self.client.post("/api/v1/adaptive/generate-plan", headers=headers)
        self.assertEqual(p2.status_code, 200)
        self.assertEqual(p2.json()["generated_tasks_count"], 0)

        # Vocal exercise must never alter general English or interview readiness scores
        before_dash = self.client.get("/api/v1/dashboard", headers=headers)
        self.assertEqual(before_dash.status_code, 200)
        eng_before = before_dash.json()["general_english_score"]
        iv_before = before_dash.json()["interview_readiness_score"]

        vocal = self.client.post(
            "/api/v1/vocal/log",
            headers=headers,
            json={
                "exercise_id": "voc-breath",
                "exercise_name": "Diaphragmatic Box Breathing",
                "duration_seconds": 180,
                "notes": "Steady breath pacing",
            },
        )
        self.assertEqual(vocal.status_code, 201)

        after_dash = self.client.get("/api/v1/dashboard", headers=headers)
        self.assertEqual(after_dash.status_code, 200)
        self.assertEqual(after_dash.json()["general_english_score"], eng_before)
        self.assertEqual(after_dash.json()["interview_readiness_score"], iv_before)

    def test_auto_ai_provider_unavailable_when_unconfigured(self) -> None:
        import asyncio
        from app.core.config import get_settings
        from app.services.ai_provider import AutoAIProvider, ProviderUnavailableError

        settings = get_settings()
        provider = AutoAIProvider(settings)
        status = provider.status()
        self.assertFalse(status.configured)

        with patch("httpx.AsyncClient.post", side_effect=OSError("connection refused")):
            with self.assertRaises(ProviderUnavailableError):
                asyncio.run(provider.generate_text("Say hello"))

    def test_health_supports_get_and_head(self) -> None:
        self.assertEqual(self.client.get("/health").status_code, 200)
        self.assertEqual(self.client.head("/health").status_code, 200)
        self.assertEqual(self.client.get("/api/v1/health").status_code, 200)
        self.assertEqual(self.client.head("/api/v1/health").status_code, 200)


if __name__ == "__main__":
    unittest.main()

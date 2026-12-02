import os
import tempfile
import unittest

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker


class FluencyOSEndToEndTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp_db = os.path.join(tempfile.gettempdir(), "fluencyos_full_test.db")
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

        cls.client = TestClient(app)
        cls.client.__enter__()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.client.__exit__(None, None, None)
        cls.test_engine.dispose()
        if os.path.exists(cls.tmp_db):
            os.remove(cls.tmp_db)

    def test_complete_learning_journey(self) -> None:
        # 1. Health check
        health = self.client.get("/api/v1/health")
        self.assertEqual(health.status_code, 200)
        self.assertTrue(health.json()["database"]["connected"])
        self.assertEqual(health.json()["phase"], 9)

        # 2. Register learner
        reg = self.client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Test Learner",
                "email": "learner@fluencyos.dev",
                "password": "securepassword1",
                "background": "Computer Science Engineering",
                "career_tracks": ["Software Development", "AI / ML Engineering"],
                "technical_topics": ["C++", "DSA", "Python", "Machine Learning", "Generative AI"],
                "daily_goal_minutes": 30,
            },
        )
        self.assertEqual(reg.status_code, 201, reg.text)
        headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

        # 3. Profile update
        prof_upd = self.client.put(
            "/api/v1/profile",
            headers=headers,
            json={"target_role": "ML Systems Engineer"},
        )
        self.assertEqual(prof_upd.status_code, 200)
        self.assertEqual(prof_upd.json()["target_role"], "ML Systems Engineer")

        # 4. Initial Assessment (submit with 1 intentional grammar mistake)
        q_res = self.client.get("/api/v1/assessment/questions", headers=headers)
        self.assertEqual(q_res.status_code, 200)
        assess_submit = self.client.post(
            "/api/v1/assessment/submit",
            headers=headers,
            json={
                "answers": {
                    "ag1": 0,  # intentional wrong answer to seed MistakeLog
                    "ag2": 1,
                    "ag3": 1,
                    "av1": 1,
                    "av2": 1,
                    "ar1": 1,
                    "al1": 1,
                    "al2": 1,
                },
                "read_aloud_transcript": q_res.json()["read_aloud_sentence"],
                "read_aloud_duration_seconds": 7.0,
                "speaking_transcript": "I am a computer science graduate focused on C++ and machine learning systems because low latency matters.",
                "speaking_duration_seconds": 12.0,
            },
        )
        self.assertEqual(assess_submit.status_code, 200, assess_submit.text)
        self.assertIn(assess_submit.json()["cefr_level"], ["A1", "A2", "B1", "B2", "C1", "C2"])

        # 5. Reading Studio
        passage = self.client.get("/api/v1/reading/passage", headers=headers)
        self.assertEqual(passage.status_code, 200)
        pj = passage.json()
        read_eval = self.client.post(
            "/api/v1/reading/submit",
            headers=headers,
            json={
                "title": pj["title"],
                "cefr_level": pj["cefr_level"],
                "topic": pj["topic"],
                "passage_text": pj["passage_text"],
                "spoken_transcript": pj["passage_text"],
                "duration_seconds": 30.0,
                "pause_count": 1,
                "difficult_words": pj["difficult_words"],
            },
        )
        self.assertEqual(read_eval.status_code, 200)
        self.assertGreater(read_eval.json()["wpm"], 0)
        self.assertGreaterEqual(read_eval.json()["accuracy_pct"], 90)

        # 6. Daily Quiz (must include spaced-repetition revision from assessment mistake)
        quiz = self.client.get("/api/v1/quiz/daily", headers=headers)
        self.assertEqual(quiz.status_code, 200)
        qj = quiz.json()
        self.assertGreaterEqual(qj["revision_count"], 1)
        q_answers = {item["id"]: 0 for item in qj["questions"]}
        quiz_res = self.client.post(
            "/api/v1/quiz/submit",
            headers=headers,
            json={"question_ids": [q["id"] for q in qj["questions"]], "answers": q_answers},
        )
        self.assertEqual(quiz_res.status_code, 200)
        self.assertGreaterEqual(quiz_res.json()["used_revision_items"], 1)

        # 7. Speaking Studio (with grammar, filler, hesitation & word-selection issues)
        ch = self.client.get("/api/v1/speaking/challenge", headers=headers)
        self.assertEqual(ch.status_code, 200)
        sp = self.client.post(
            "/api/v1/speaking/submit",
            headers=headers,
            json={
                "prompt_title": ch.json()["title"],
                "prompt_text": ch.json()["prompt_text"],
                "category": ch.json()["category"],
                "transcript": "Um we chose C++ because that thing was very good and we wanted to discuss about memory overhead without doing a mistake.",
                "duration_seconds": 15.0,
                "hesitation_events": 2,
                "pause_duration_seconds": 4.2,
            },
        )
        self.assertEqual(sp.status_code, 200)
        self.assertGreaterEqual(sp.json()["filler_count"], 1)
        self.assertGreaterEqual(len(sp.json()["grammar_feedback"]), 1)
        self.assertGreaterEqual(len(sp.json()["word_selection_feedback"]), 1)

        # 8. AI Conversation
        conv = self.client.post(
            "/api/v1/conversation/start",
            headers=headers,
            json={"scenario_type": "professional", "topic": "API latency"},
        )
        self.assertEqual(conv.status_code, 201)
        cid = conv.json()["id"]
        msg = self.client.post(
            f"/api/v1/conversation/{cid}/message",
            headers=headers,
            json={"message": "We profiled the query and added an index to reduce tail latency."},
        )
        self.assertEqual(msg.status_code, 200)
        end_conv = self.client.post(f"/api/v1/conversation/{cid}/end", headers=headers)
        self.assertEqual(end_conv.status_code, 200)
        self.assertEqual(end_conv.json()["status"], "completed")

        # 9. Interview Studio & Evaluation (short vague answer triggers follow-up)
        iv = self.client.post(
            "/api/v1/interview/start",
            headers=headers,
            json={
                "title": "C++ & GenAI Mock",
                "interview_type": "Technical",
                "job_description": "Build low-latency inference pipelines in C++ and Python.",
                "focus_topics": ["C++", "Python", "Generative AI"],
            },
        )
        self.assertEqual(iv.status_code, 201)
        iv_id = iv.json()["session_id"]

        ans1 = self.client.post(
            f"/api/v1/interview/{iv_id}/answer",
            headers=headers,
            json={
                "question_index": 1,
                "question_text": iv.json()["question_text"],
                "is_follow_up": False,
                "transcript": "I used vectors in C++.",
                "duration_seconds": 5.0,
                "hesitation_events": 0,
                "pause_duration_seconds": 0.0,
            },
        )
        self.assertEqual(ans1.status_code, 200)
        self.assertTrue(ans1.json()["next_is_follow_up"])

        fin = self.client.post(f"/api/v1/interview/{iv_id}/finish", headers=headers)
        self.assertEqual(fin.status_code, 200)
        self.assertIsNotNone(fin.json()["overall_score"])
        # Strict evaluator must NOT inflate a 5-word answer ("I used vectors in C++.")
        self.assertLess(fin.json()["overall_score"], 50)
        self.assertIn(
            fin.json()["summary_report"]["hiring_bar_verdict"],
            ["No-Hire", "Lean No-Hire"],
        )
        self.assertGreaterEqual(len(fin.json()["summary_report"]["full_transcript"]), 2)

        # 10. Adaptive Learning Engine (targets hesitations & mistakes in next-day tasks)
        adap = self.client.post("/api/v1/adaptive/generate-plan", headers=headers)
        self.assertEqual(adap.status_code, 200)
        self.assertGreaterEqual(adap.json()["generated_tasks_count"], 1)

        # 11. Video Learning (podcasts, movie clips, web-series, TED & AI talks)
        vids = self.client.get("/api/v1/videos", headers=headers)
        self.assertEqual(vids.status_code, 200)
        self.assertGreaterEqual(len(vids.json()), 10)
        formats = {v["format_tag"] for v in vids.json()}
        self.assertTrue({"Podcast", "Movie Clip", "Web-Series", "TED Talk"}.issubset(formats))
        self.assertEqual(sum(1 for v in vids.json() if v["is_daily_pick"]), 1)
        custom_vid = self.client.post(
            "/api/v1/videos/submit",
            headers=headers,
            json={
                "video_id": "custom-eIho2S0ZahI",
                "answers": {},
                "summary_transcript": "This talk explains how vocal cadence, honesty, and deliberate pauses keep engineering presentations engaging and clear.",
                "summary_duration_seconds": 12.0,
            },
        )
        self.assertEqual(custom_vid.status_code, 200)
        self.assertEqual(custom_vid.json()["comprehension_score"], 100)
        vid_sub = self.client.post(
            "/api/v1/videos/submit",
            headers=headers,
            json={
                "video_id": vids.json()[0]["id"],
                "answers": {"vq1": 1, "vq2": 1},
                "summary_transcript": "The speaker explained how prosody and deliberate pauses make communication memorable.",
                "summary_duration_seconds": 10.0,
            },
        )
        self.assertEqual(vid_sub.status_code, 200)
        self.assertEqual(vid_sub.json()["comprehension_score"], 100)

        # 12. Vocal Exercises (separate from English & Interview scores)
        dash_before = self.client.get("/api/v1/dashboard?mode=actual", headers=headers).json()
        voc_exs = self.client.get("/api/v1/vocal/exercises", headers=headers).json()
        voc_log = self.client.post(
            "/api/v1/vocal/log",
            headers=headers,
            json={
                "exercise_id": voc_exs[0]["id"],
                "exercise_name": voc_exs[0]["name"],
                "duration_seconds": 45,
                "notes": "Calm breathing",
            },
        )
        self.assertEqual(voc_log.status_code, 201)
        dash_after = self.client.get("/api/v1/dashboard?mode=actual", headers=headers).json()
        self.assertEqual(dash_before["general_english_score"], dash_after["general_english_score"])
        self.assertEqual(
            dash_before["interview_readiness_score"],
            dash_after["interview_readiness_score"],
        )

        # 13. Analytics & Mistake History
        ov = self.client.get("/api/v1/analytics/overview?period=weekly", headers=headers)
        self.assertEqual(ov.status_code, 200)
        self.assertGreaterEqual(ov.json()["sessions_count"]["speaking"], 1)
        self.assertGreaterEqual(ov.json()["sessions_count"]["interviews"], 1)
        self.assertGreaterEqual(ov.json()["today_summary"]["hesitation_events_today"], 2)
        self.assertGreaterEqual(ov.json()["today_summary"]["word_selection_notes_today"], 1)

        mistakes = self.client.get("/api/v1/analytics/mistakes?q=discuss", headers=headers)
        self.assertEqual(mistakes.status_code, 200)
        self.assertGreaterEqual(len(mistakes.json()), 1)

        # 14. Production config guard & speech endpoint validation
        from app.core.config import Settings
        prod_bad = Settings(app_env="production", jwt_secret_key="dev-only-change-me-in-production-fluencyos")
        with self.assertRaises(RuntimeError):
            prod_bad.validate_production_settings()
        prod_good = Settings(app_env="production", jwt_secret_key="a-very-long-random-production-jwt-secret-key")
        prod_good.validate_production_settings()

        empty_audio = self.client.post(
            "/api/v1/speech/transcribe",
            headers=headers,
            files={"file": ("empty.webm", b"", "audio/webm")},
        )
        self.assertEqual(empty_audio.status_code, 400)

        from app.db.session import normalize_database_url
        self.assertEqual(
            normalize_database_url("postgresql://postgres:pw@db.abc.supabase.co:5432/postgres"),
            "postgresql+psycopg://postgres:pw@db.abc.supabase.co:5432/postgres?sslmode=require",
        )
        self.assertEqual(
            normalize_database_url("sqlite:///./fluencyos.db"),
            "sqlite:///./fluencyos.db",
        )

        # 15. Verify live interview WebSocket endpoint rejects invalid token cleanly
        with self.client.websocket_connect(
            "/api/v1/interview/live-ws?session_id=nonexistent&token=badtoken"
        ) as ws:
            msg = ws.receive_json()
            self.assertEqual(msg["type"], "error")

        # 16. Verify finalize_live_turns persists MediaPipe vision_summary & look_away_timeline
        import asyncio
        from sqlalchemy import select
        from app.models.user import User
        from app.services.phase4_5_6_service import phase456_service

        live_start = self.client.post(
            "/api/v1/interview/start",
            headers=headers,
            json={
                "interview_type": "Technical",
                "title": "Live Vision Test",
                "job_description": "Optimize low-latency backend services.",
                "focus_topics": ["Redis", "Latency"],
            },
        )
        self.assertEqual(live_start.status_code, 201)
        live_iv_id = live_start.json()["session_id"]

        vision_summary_payload = {
            "frames_analyzed": 120,
            "eye_contact_pct": 82.5,
            "face_present_pct": 98.0,
            "head_stability_pct": 91.2,
        }
        look_away_payload = [
            {"at": "00:18", "hint": "Turned head right", "face_present": True}
        ]
        with self.TestSessionLocal() as db:
            user = db.scalar(select(User))
            asyncio.run(
                phase456_service.finalize_live_turns(
                    db=db,
                    user=user,
                    session_id=live_iv_id,
                    turns=[
                        {
                            "question": "Explain how you tuned Redis latency.",
                            "answer": "I profiled hot keys and added local in-memory caching to reduce P99 latency by forty percent.",
                            "duration_seconds": 9.0,
                            "timestamp_label": "00:05",
                            "stuck_moments": [],
                        }
                    ],
                    full_transcript=[
                        {"speaker": "interviewer", "start_time": "00:01", "end_time": "00:04", "text": "Explain how you tuned Redis latency."},
                        {"speaker": "candidate", "start_time": "00:05", "end_time": "00:14", "text": "I profiled hot keys and added local in-memory caching to reduce P99 latency by forty percent."},
                    ],
                    vision_summary=vision_summary_payload,
                    look_away_timeline=look_away_payload,
                )
            )

        live_detail = self.client.get(f"/api/v1/interview/{live_iv_id}", headers=headers)
        self.assertEqual(live_detail.status_code, 200)
        summary_report = live_detail.json()["summary_report"]
        self.assertEqual(summary_report["vision_summary"], vision_summary_payload)
        self.assertEqual(summary_report["look_away_timeline"], look_away_payload)


if __name__ == "__main__":
    unittest.main()

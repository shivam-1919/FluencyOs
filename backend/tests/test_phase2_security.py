import os
import tempfile
import unittest

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker


class Phase2SecurityAndIsolationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp_db = os.path.join(tempfile.gettempdir(), "fluencyos_phase2_test.db")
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

    def test_cross_user_isolation_and_adaptive_scoping(self) -> None:
        from app.api.v1.endpoints.auth import _auth_attempts

        _auth_attempts.clear()
        _, headers_a = self._register_and_headers("user_a@example.com", "User A")
        token_b, headers_b = self._register_and_headers("user_b@example.com", "User B")

        iv = self.client.post(
            "/api/v1/interview/start",
            headers=headers_a,
            json={
                "title": "A Private Interview",
                "interview_type": "Technical",
                "job_description": "Distributed cache latency",
                "focus_topics": ["DSA", "DBMS"],
            },
        )
        self.assertEqual(iv.status_code, 201)
        iv_id_a = iv.json()["session_id"]

        # Submit short hesitant answer for User A
        ans = self.client.post(
            f"/api/v1/interview/{iv_id_a}/answer",
            headers=headers_a,
            json={
                "question_index": 1,
                "question_text": iv.json()["question_text"],
                "is_follow_up": False,
                "transcript": "I used hash map.",
                "duration_seconds": 8.0,
                "hesitation_events": 3,
                "pause_duration_seconds": 4.2,
            },
        )
        self.assertEqual(ans.status_code, 200)

        # User B must not access or finish User A's interview
        self.assertEqual(
            self.client.get(f"/api/v1/interview/{iv_id_a}", headers=headers_b).status_code,
            404,
        )
        self.assertEqual(
            self.client.post(f"/api/v1/interview/{iv_id_a}/finish", headers=headers_b).status_code,
            404,
        )

        # WebSocket must reject User B trying to join User A's interview session
        with self.client.websocket_connect(
            f"/api/v1/interview/live-ws?session_id={iv_id_a}&token={token_b}"
        ) as ws:
            msg = ws.receive_json()
            self.assertEqual(msg["type"], "error")

        # User B must not toggle User A's daily task
        dash_a = self.client.get("/api/v1/dashboard?mode=actual", headers=headers_a).json()
        task_a_id = dash_a["daily_tasks"][0]["id"]
        self.assertEqual(
            self.client.patch(
                f"/api/v1/dashboard/tasks/{task_a_id}/toggle", headers=headers_b
            ).status_code,
            404,
        )

        # Adaptive plan for User A picks up User A's interview retry, while User B does NOT
        plan_a = self.client.post("/api/v1/adaptive/generate-plan", headers=headers_a)
        self.assertEqual(plan_a.status_code, 200)
        dash_a_after = self.client.get("/api/v1/dashboard?mode=actual", headers=headers_a).json()
        self.assertTrue(
            any("Interview retry:" in t["title"] for t in dash_a_after["daily_tasks"])
        )

        plan_b = self.client.post("/api/v1/adaptive/generate-plan", headers=headers_b)
        self.assertEqual(plan_b.status_code, 200)
        dash_b_after = self.client.get("/api/v1/dashboard?mode=actual", headers=headers_b).json()
        self.assertFalse(
            any("Interview retry:" in t["title"] for t in dash_b_after["daily_tasks"])
        )

    def test_auth_rate_limiting_enforced(self) -> None:
        from app.api.v1.endpoints.auth import _AUTH_MAX_ATTEMPTS, _auth_attempts

        _auth_attempts.clear()
        for _ in range(_AUTH_MAX_ATTEMPTS):
            res = self.client.post(
                "/api/v1/auth/login",
                json={"email": "nobody@example.com", "password": "wrongpassword"},
            )
            self.assertEqual(res.status_code, 401)

        blocked = self.client.post(
            "/api/v1/auth/login",
            json={"email": "nobody@example.com", "password": "wrongpassword"},
        )
        self.assertEqual(blocked.status_code, 429)
        _auth_attempts.clear()

    def test_single_origin_spa_static_serving(self) -> None:
        from fastapi.testclient import TestClient
        from app.main import create_app

        with tempfile.TemporaryDirectory() as tmpdir:
            assets_dir = os.path.join(tmpdir, "assets")
            os.makedirs(assets_dir, exist_ok=True)
            with open(os.path.join(tmpdir, "index.html"), "w", encoding="utf-8") as f:
                f.write("<!doctype html><html><body>FluencyOS SPA</body></html>")
            with open(os.path.join(tmpdir, "manifest.webmanifest"), "w", encoding="utf-8") as f:
                f.write('{"name":"FluencyOS"}')

            prev = os.environ.get("FLUENCYOS_STATIC_DIR")
            os.environ["FLUENCYOS_STATIC_DIR"] = tmpdir
            try:
                spa_app = create_app()
                spa_client = TestClient(spa_app)
                self.assertEqual(spa_client.get("/").status_code, 200)
                self.assertIn("FluencyOS SPA", spa_client.get("/interview").text)
                self.assertIn("FluencyOS", spa_client.get("/manifest.webmanifest").text)
                self.assertEqual(spa_client.get("/api/v1/health").json()["status"], "ok")
                self.assertEqual(spa_client.get("/api/v1/unknown-route").status_code, 404)
            finally:
                if prev is None:
                    os.environ.pop("FLUENCYOS_STATIC_DIR", None)
                else:
                    os.environ["FLUENCYOS_STATIC_DIR"] = prev


if __name__ == "__main__":
    unittest.main()

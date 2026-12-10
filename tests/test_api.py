import base64
import sqlite3
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

from hf_prototype import create_app


class ApiIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temporary_directory.name) / "test.sqlite3"
        self.app = create_app(
            {
                "TESTING": True,
                "DATABASE": str(self.database_path),
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.temporary_directory.cleanup()

    def booking_payload(self, **overrides):
        payload = {
            "session_type": "Personal wellbeing introduction",
            "booking_date": date.today().isoformat(),
            "slot_time": "09:30",
            "name": "Demo Person",
            "email": "demo@example.test",
            "consent": True,
        }
        payload.update(overrides)
        return payload

    def test_feature_pages_render_with_security_headers(self):
        for path in ("/", "/mood", "/assessment", "/breathing", "/courses", "/booking"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.headers["X-Frame-Options"], "DENY")
                self.assertIn("Content-Security-Policy", response.headers)

    def test_mood_stores_only_encrypted_reflection_payload_and_survives_app_restart(self):
        encrypted_payload = {
            "reflection_ciphertext": base64.b64encode(b"c" * 32).decode("ascii"),
            "reflection_salt": base64.b64encode(b"s" * 16).decode("ascii"),
            "reflection_iv": base64.b64encode(b"i" * 12).decode("ascii"),
        }
        payload = {
            "id": "01b7cfd5-80db-4fc7-b8e9-8c85b7906992",
            "mood": "Calm",
            "mood_date": date.today().isoformat(),
            **encrypted_payload,
        }

        response = self.client.post("/api/moods", json=payload)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json["entry"]["reflection_ciphertext"], encrypted_payload["reflection_ciphertext"])
        self.assertNotIn("reflection", response.json["entry"])
        restarted_app = create_app(
            {"TESTING": True, "DATABASE": str(self.database_path)}
        )
        persisted = restarted_app.test_client().get("/api/moods").json["entries"]
        self.assertEqual(len(persisted), 1)
        self.assertEqual(persisted[0]["reflection_salt"], encrypted_payload["reflection_salt"])

    def test_mood_rejects_plaintext_and_incomplete_encryption(self):
        base = {
            "id": "01b7cfd5-80db-4fc7-b8e9-8c85b7906992",
            "mood": "Happy",
            "mood_date": date.today().isoformat(),
        }
        for extra in (
            {"reflection": "private plaintext"},
            {"reflection_ciphertext": "Y2lwaGVydGV4dA=="},
            {
                "reflection_ciphertext": "Y2lwaGVydGV4dA==",
                "reflection_salt": "c2FsdA==",
                "reflection_iv": "aXY=",
            },
        ):
            with self.subTest(extra=extra):
                response = self.client.post("/api/moods", json={**base, **extra})
                self.assertEqual(response.status_code, 400)
                self.assertIn("error", response.json)

    def test_mood_requires_json_and_rejects_invalid_date_or_mood(self):
        self.assertEqual(self.client.post("/api/moods", data="{}").status_code, 415)
        base = {
            "id": "01b7cfd5-80db-4fc7-b8e9-8c85b7906992",
            "mood": "Happy",
            "mood_date": date.today().isoformat(),
        }
        for changes in (
            {"mood": "Unknown"},
            {"mood_date": "not-a-date"},
            {"mood_date": "2999-01-01"},
        ):
            with self.subTest(changes=changes):
                response = self.client.post("/api/moods", json={**base, **changes})
                self.assertEqual(response.status_code, 400)

    def test_assessment_accepts_score_boundaries_and_rejects_invalid_values(self):
        for score in (0, 100):
            with self.subTest(score=score):
                response = self.client.post("/api/assessments", json={"score": score})
                self.assertEqual(response.status_code, 201)
        for score in (True, -1, 101, 42.5):
            with self.subTest(score=score):
                response = self.client.post("/api/assessments", json={"score": score})
                self.assertEqual(response.status_code, 400)
        raw_answers = self.client.post(
            "/api/assessments", json={"score": 50, "answers": ["private"]}
        )
        self.assertEqual(raw_answers.status_code, 400)
        self.assertEqual(len(self.client.get("/api/assessments").json["results"]), 2)

    def test_breathing_session_persists_and_validates_duration(self):
        response = self.client.post(
            "/api/breathing-sessions", json={"duration_minutes": 3}
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json["count"], 1)
        self.assertEqual(self.client.get("/api/breathing-sessions").json["count"], 1)
        invalid = self.client.post(
            "/api/breathing-sessions", json={"duration_minutes": 2}
        )
        self.assertEqual(invalid.status_code, 400)

    def test_course_bookmarks_are_validated_idempotent_and_removable(self):
        self.assertEqual(
            self.client.put("/api/bookmarks/unknown-course").status_code, 404
        )
        added = self.client.put("/api/bookmarks/stress-less")
        repeated = self.client.put("/api/bookmarks/stress-less")
        self.assertEqual(added.status_code, 200)
        self.assertEqual(repeated.json["course_ids"], ["stress-less"])
        removed = self.client.delete("/api/bookmarks/stress-less")
        self.assertEqual(removed.status_code, 204)
        self.assertEqual(self.client.get("/api/bookmarks").json["course_ids"], [])

    def test_sqlite_rejects_orphan_bookmarks_and_partial_encryption(self):
        connection = sqlite3.connect(self.database_path)
        connection.execute("PRAGMA foreign_keys = ON")
        with self.assertRaises(sqlite3.IntegrityError):
            connection.execute(
                """
                INSERT INTO course_bookmarks (profile_id, course_id, created_at)
                VALUES (1, 'missing-course', 'now')
                """
            )
        with self.assertRaises(sqlite3.IntegrityError):
            connection.execute(
                """
                INSERT INTO mood_entries (
                    id, profile_id, mood, mood_date, reflection_ciphertext, created_at
                ) VALUES (?, 1, 'Happy', ?, 'ciphertext', 'now')
                """,
                ("01b7cfd5-80db-4fc7-b8e9-8c85b7906992", date.today().isoformat()),
            )
        connection.close()

    def test_booking_duplicate_slot_returns_conflict_and_removes_availability(self):
        payload = self.booking_payload()
        created = self.client.post("/api/bookings", json=payload)
        duplicate = self.client.post(
            "/api/bookings", json={**payload, "name": "Another Demo Person"}
        )

        self.assertEqual(created.status_code, 201)
        self.assertEqual(duplicate.status_code, 409)
        slots = self.client.get(
            f"/api/availability?date={payload['booking_date']}"
        ).json["slots"]
        self.assertNotIn("09:30", [slot["time"] for slot in slots])
        self.assertEqual(len(self.client.get("/api/bookings").json["bookings"]), 1)

    def test_concurrent_bookings_for_same_slot_create_exactly_one_booking(self):
        barrier = threading.Barrier(2)

        def book(name):
            with self.app.test_client() as client:
                barrier.wait(timeout=5)
                return client.post(
                    "/api/bookings",
                    json=self.booking_payload(name=name),
                ).status_code

        with ThreadPoolExecutor(max_workers=2) as executor:
            responses = list(executor.map(book, ("Demo One", "Demo Two")))

        self.assertCountEqual(responses, [201, 409])
        self.assertEqual(len(self.client.get("/api/bookings").json["bookings"]), 1)

    def test_booking_validation_rejects_unconfirmed_and_out_of_range_requests(self):
        unconfirmed = self.client.post(
            "/api/bookings", json=self.booking_payload(consent=False)
        )
        outside_range = self.client.post(
            "/api/bookings",
            json=self.booking_payload(booking_date="2999-01-01"),
        )
        invalid_slot = self.client.post(
            "/api/bookings", json=self.booking_payload(slot_time="12:00")
        )

        self.assertEqual(unconfirmed.status_code, 400)
        self.assertEqual(outside_range.status_code, 400)
        self.assertEqual(invalid_slot.status_code, 400)
        self.assertEqual(self.client.get("/api/bookings").json["bookings"], [])

    def test_mood_delete_is_persistent_and_unknown_ids_return_not_found(self):
        entry_id = "01b7cfd5-80db-4fc7-b8e9-8c85b7906992"
        created = self.client.post(
            "/api/moods",
            json={
                "id": entry_id,
                "mood": "Neutral",
                "mood_date": date.today().isoformat(),
            },
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(self.client.delete(f"/api/moods/{entry_id}").status_code, 204)
        self.assertEqual(self.client.get("/api/moods").json["entries"], [])
        self.assertEqual(
            self.client.delete(f"/api/moods/{entry_id}").status_code, 404
        )


if __name__ == "__main__":
    unittest.main()

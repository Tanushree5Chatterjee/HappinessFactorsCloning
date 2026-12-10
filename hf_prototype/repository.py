import json
import uuid
from datetime import datetime, timezone

from .db import get_db

LOCAL_PROFILE_ID = 1


def utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def list_moods():
    rows = get_db().execute(
        """
        SELECT id, mood, mood_date, reflection_ciphertext, reflection_salt,
               reflection_iv, created_at
        FROM mood_entries
        WHERE profile_id = ?
        ORDER BY created_at DESC
        """,
        (LOCAL_PROFILE_ID,),
    ).fetchall()
    return [dict(row) for row in rows]


def create_mood(values):
    entry_id = values["id"]
    created_at = utc_now()
    cursor = get_db().execute(
        """
        INSERT INTO mood_entries (
            id, profile_id, mood, mood_date, reflection_ciphertext,
            reflection_salt, reflection_iv, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO NOTHING
        """,
        (
            entry_id,
            LOCAL_PROFILE_ID,
            values["mood"],
            values["mood_date"],
            values.get("reflection_ciphertext"),
            values.get("reflection_salt"),
            values.get("reflection_iv"),
            created_at,
        ),
    )
    if cursor.rowcount == 0:
        return None
    get_db().commit()
    return {
        "id": entry_id,
        "mood": values["mood"],
        "mood_date": values["mood_date"],
        "reflection_ciphertext": values.get("reflection_ciphertext"),
        "reflection_salt": values.get("reflection_salt"),
        "reflection_iv": values.get("reflection_iv"),
        "created_at": created_at,
    }


def delete_mood(entry_id):
    cursor = get_db().execute(
        "DELETE FROM mood_entries WHERE id = ? AND profile_id = ?",
        (entry_id, LOCAL_PROFILE_ID),
    )
    get_db().commit()
    return cursor.rowcount > 0


def list_assessments():
    rows = get_db().execute(
        """
        SELECT id, score, completed_at
        FROM assessment_results
        WHERE profile_id = ?
        ORDER BY completed_at DESC
        """,
        (LOCAL_PROFILE_ID,),
    ).fetchall()
    return [dict(row) for row in rows]


def create_assessment(score):
    result = {
        "id": str(uuid.uuid4()),
        "score": score,
        "completed_at": utc_now(),
    }
    get_db().execute(
        """
        INSERT INTO assessment_results (id, profile_id, score, completed_at)
        VALUES (?, ?, ?, ?)
        """,
        (result["id"], LOCAL_PROFILE_ID, result["score"], result["completed_at"]),
    )
    get_db().commit()
    return result


def count_breathing_sessions():
    row = get_db().execute(
        "SELECT COUNT(*) AS count FROM breathing_sessions WHERE profile_id = ?",
        (LOCAL_PROFILE_ID,),
    ).fetchone()
    return row["count"]


def create_breathing_session(duration_minutes):
    result = {
        "id": str(uuid.uuid4()),
        "duration_minutes": duration_minutes,
        "completed_at": utc_now(),
    }
    get_db().execute(
        """
        INSERT INTO breathing_sessions (id, profile_id, duration_minutes, completed_at)
        VALUES (?, ?, ?, ?)
        """,
        (result["id"], LOCAL_PROFILE_ID, duration_minutes, result["completed_at"]),
    )
    get_db().commit()
    return result


def list_courses(category=None):
    database = get_db()
    if category:
        rows = database.execute(
            """
            SELECT id, title, category, duration_minutes, level, description, tags_json
            FROM courses WHERE category = ? ORDER BY title
            """,
            (category,),
        ).fetchall()
    else:
        rows = database.execute(
            """
            SELECT id, title, category, duration_minutes, level, description, tags_json
            FROM courses ORDER BY title
            """
        ).fetchall()
    return [
        {
            "id": row["id"],
            "title": row["title"],
            "category": row["category"],
            "duration_minutes": row["duration_minutes"],
            "duration": f'{row["duration_minutes"]} min',
            "level": row["level"],
            "description": row["description"],
            "tags": json.loads(row["tags_json"]),
        }
        for row in rows
    ]


def list_course_categories():
    rows = get_db().execute(
        "SELECT DISTINCT category FROM courses ORDER BY category"
    ).fetchall()
    return [row["category"] for row in rows]


def course_exists(course_id):
    return get_db().execute(
        "SELECT 1 FROM courses WHERE id = ?",
        (course_id,),
    ).fetchone() is not None


def list_bookmarks():
    rows = get_db().execute(
        "SELECT course_id FROM course_bookmarks WHERE profile_id = ? ORDER BY created_at DESC",
        (LOCAL_PROFILE_ID,),
    ).fetchall()
    return [row["course_id"] for row in rows]


def add_bookmark(course_id):
    get_db().execute(
        """
        INSERT INTO course_bookmarks (profile_id, course_id, created_at)
        VALUES (?, ?, ?)
        ON CONFLICT(profile_id, course_id) DO NOTHING
        """,
        (LOCAL_PROFILE_ID, course_id, utc_now()),
    )
    get_db().commit()


def remove_bookmark(course_id):
    get_db().execute(
        "DELETE FROM course_bookmarks WHERE profile_id = ? AND course_id = ?",
        (LOCAL_PROFILE_ID, course_id),
    )
    get_db().commit()


def get_available_slots(booking_date, slots):
    rows = get_db().execute(
        "SELECT slot_time FROM bookings WHERE booking_date = ?",
        (booking_date,),
    ).fetchall()
    booked = {row["slot_time"] for row in rows}
    return [
        {"time": slot_time, "label": label}
        for slot_time, label in slots
        if slot_time not in booked
    ]


def list_bookings():
    rows = get_db().execute(
        """
        SELECT id, session_type, booking_date, slot_time, name, email, created_at
        FROM bookings
        WHERE profile_id = ?
        ORDER BY booking_date, slot_time
        """,
        (LOCAL_PROFILE_ID,),
    ).fetchall()
    return [dict(row) for row in rows]


def create_booking(values):
    booking_id = str(uuid.uuid4())
    created_at = utc_now()
    cursor = get_db().execute(
        """
        INSERT INTO bookings (
            id, profile_id, session_type, booking_date, slot_time, name, email, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(booking_date, slot_time) DO NOTHING
        """,
        (
            booking_id,
            LOCAL_PROFILE_ID,
            values["session_type"],
            values["booking_date"],
            values["slot_time"],
            values["name"],
            values["email"],
            created_at,
        ),
    )
    get_db().commit()
    if cursor.rowcount == 0:
        return None
    return {
        "id": booking_id,
        **values,
        "created_at": created_at,
    }

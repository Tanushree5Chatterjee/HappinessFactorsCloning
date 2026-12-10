import json
import sqlite3

from flask import current_app, g

from .catalog import COURSES


SCHEMA = """
CREATE TABLE IF NOT EXISTS profiles (
    id INTEGER PRIMARY KEY,
    label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mood_entries (
    id TEXT PRIMARY KEY,
    profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    mood TEXT NOT NULL CHECK (mood IN ('Happy', 'Calm', 'Neutral', 'Sad', 'Stressed')),
    mood_date TEXT NOT NULL,
    reflection_ciphertext TEXT,
    reflection_salt TEXT,
    reflection_iv TEXT,
    created_at TEXT NOT NULL,
    CHECK (
        (reflection_ciphertext IS NULL AND reflection_salt IS NULL AND reflection_iv IS NULL)
        OR
        (reflection_ciphertext IS NOT NULL AND reflection_salt IS NOT NULL AND reflection_iv IS NOT NULL)
    )
);
CREATE INDEX IF NOT EXISTS idx_mood_entries_profile_date
    ON mood_entries(profile_id, mood_date, created_at);

CREATE TABLE IF NOT EXISTS assessment_results (
    id TEXT PRIMARY KEY,
    profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
    completed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_assessment_profile_date
    ON assessment_results(profile_id, completed_at);

CREATE TABLE IF NOT EXISTS breathing_sessions (
    id TEXT PRIMARY KEY,
    profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes IN (1, 3, 5, 10)),
    completed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    level TEXT NOT NULL,
    description TEXT NOT NULL,
    tags_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS course_bookmarks (
    profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (profile_id, course_id)
);

CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    session_type TEXT NOT NULL,
    booking_date TEXT NOT NULL,
    slot_time TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (booking_date, slot_time)
);
"""


def get_db():
    if "database" not in g:
        database = sqlite3.connect(current_app.config["DATABASE"], timeout=5)
        database.row_factory = sqlite3.Row
        database.execute("PRAGMA foreign_keys = ON")
        database.execute("PRAGMA busy_timeout = 5000")
        g.database = database
    return g.database


def close_db(error=None):
    database = g.pop("database", None)
    if database is not None:
        database.close()


def initialize_database():
    database = get_db()
    database.executescript(SCHEMA)
    database.execute(
        "INSERT OR IGNORE INTO profiles (id, label) VALUES (1, 'Local prototype profile')"
    )
    database.executemany(
        """
        INSERT OR IGNORE INTO courses
            (id, title, category, duration_minutes, level, description, tags_json)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (
                course["id"],
                course["title"],
                course["category"],
                course["duration_minutes"],
                course["level"],
                course["description"],
                json.dumps(course["tags"]),
            )
            for course in COURSES
        ],
    )
    database.commit()

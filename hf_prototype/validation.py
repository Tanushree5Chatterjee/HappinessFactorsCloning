import base64
import binascii
import re
import uuid
from datetime import date, timedelta

from flask import abort, request

from .catalog import DEMO_SESSION_TYPES, DEMO_SLOTS

ALLOWED_MOODS = {"Happy", "Calm", "Neutral", "Sad", "Stressed"}
ALLOWED_BREATHING_DURATIONS = {1, 3, 5, 10}
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
ENCRYPTED_REFLECTION_FIELDS = {
    "reflection_ciphertext",
    "reflection_salt",
    "reflection_iv",
}


def json_object():
    if not request.is_json:
        abort(415, description="Requests must use the application/json content type.")
    payload = request.get_json()
    if not isinstance(payload, dict):
        abort(400, description="The request body must be a JSON object.")
    return payload


def reject_unknown_fields(payload, allowed_fields):
    unknown = set(payload) - set(allowed_fields)
    if unknown:
        abort(400, description=f"Unexpected field: {sorted(unknown)[0]}.")


def validate_mood_payload(payload):
    allowed_fields = {"id", "mood", "mood_date", *ENCRYPTED_REFLECTION_FIELDS}
    reject_unknown_fields(payload, allowed_fields)
    entry_id = payload.get("id")
    if not isinstance(entry_id, str):
        abort(400, description="A mood entry ID is required.")
    try:
        parsed_id = uuid.UUID(entry_id)
    except ValueError:
        abort(400, description="The mood entry ID must be a UUID.")
    if str(parsed_id) != entry_id:
        abort(400, description="The mood entry ID must be a canonical UUID.")
    mood = payload.get("mood")
    mood_date = payload.get("mood_date")
    if not isinstance(mood, str) or mood not in ALLOWED_MOODS:
        abort(400, description="Choose one of the available mood options.")
    if not isinstance(mood_date, str):
        abort(400, description="A mood date is required.")
    try:
        parsed_date = date.fromisoformat(mood_date)
    except ValueError:
        abort(400, description="The mood date must use YYYY-MM-DD format.")
    if parsed_date.isoformat() != mood_date or parsed_date > date.today():
        abort(400, description="The mood date is invalid or in the future.")

    encryption_values = {field: payload.get(field) for field in ENCRYPTED_REFLECTION_FIELDS}
    if any(value is not None for value in encryption_values.values()):
        if not all(isinstance(value, str) for value in encryption_values.values()):
            abort(400, description="Encrypted reflection data must include ciphertext, salt, and IV.")
        if any(len(value) > 4096 for value in encryption_values.values()):
            abort(400, description="Encrypted reflection data is too large.")
        try:
            ciphertext = base64.b64decode(encryption_values["reflection_ciphertext"], validate=True)
            salt = base64.b64decode(encryption_values["reflection_salt"], validate=True)
            iv = base64.b64decode(encryption_values["reflection_iv"], validate=True)
        except (binascii.Error, ValueError):
            abort(400, description="Encrypted reflection data must be valid base64.")
        if len(ciphertext) < 16 or len(salt) != 16 or len(iv) != 12:
            abort(400, description="Encrypted reflection data has an invalid length.")
    else:
        encryption_values = {
            "reflection_ciphertext": None,
            "reflection_salt": None,
            "reflection_iv": None,
        }
    return {"id": entry_id, "mood": mood, "mood_date": mood_date, **encryption_values}


def validate_assessment_payload(payload):
    reject_unknown_fields(payload, {"score"})
    score = payload.get("score")
    if type(score) is not int or not 0 <= score <= 100:
        abort(400, description="Assessment score must be a whole number from 0 to 100.")
    return score


def validate_breathing_payload(payload):
    reject_unknown_fields(payload, {"duration_minutes"})
    duration = payload.get("duration_minutes")
    if type(duration) is not int or duration not in ALLOWED_BREATHING_DURATIONS:
        abort(400, description="Choose a supported breathing session length.")
    return duration


def validate_booking_payload(payload):
    reject_unknown_fields(
        payload,
        {"session_type", "booking_date", "slot_time", "name", "email", "consent"},
    )
    session_type = payload.get("session_type")
    if not isinstance(session_type, str) or session_type not in DEMO_SESSION_TYPES:
        abort(400, description="Choose one of the available fictional demo session types.")

    booking_date = payload.get("booking_date")
    if not isinstance(booking_date, str):
        abort(400, description="Choose a demo date.")
    try:
        parsed_date = date.fromisoformat(booking_date)
    except ValueError:
        abort(400, description="The demo date must use YYYY-MM-DD format.")
    today = date.today()
    if (
        parsed_date.isoformat() != booking_date
        or parsed_date < today
        or parsed_date > today + timedelta(days=30)
    ):
        abort(400, description="Choose a date within the next 30 days.")

    slot_time = payload.get("slot_time")
    if not isinstance(slot_time, str) or slot_time not in {slot for slot, _ in DEMO_SLOTS}:
        abort(400, description="Choose one of the listed fictional demo times.")
    name = payload.get("name")
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 80:
        abort(400, description="Enter a demo name of no more than 80 characters.")
    email = payload.get("email")
    if not isinstance(email, str) or len(email) > 254 or not EMAIL_PATTERN.fullmatch(email.strip()):
        abort(400, description="Enter a valid demo email address.")
    if payload.get("consent") is not True:
        abort(400, description="Confirm that this is a fictional demo booking.")
    return {
        "session_type": session_type,
        "booking_date": booking_date,
        "slot_time": slot_time,
        "name": name.strip(),
        "email": email.strip(),
    }

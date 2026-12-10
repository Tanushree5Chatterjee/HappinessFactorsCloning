from datetime import date, timedelta

from flask import Blueprint, abort, jsonify, request

from . import repository
from .catalog import DEMO_SLOTS
from .validation import (
    json_object,
    validate_assessment_payload,
    validate_booking_payload,
    validate_breathing_payload,
    validate_mood_payload,
)

api = Blueprint("api", __name__, url_prefix="/api")


@api.get("/moods")
def get_moods():
    return jsonify(entries=repository.list_moods())


@api.post("/moods")
def post_mood():
    values = validate_mood_payload(json_object())
    entry = repository.create_mood(values)
    if entry is None:
        return jsonify(error="That mood entry ID is already in use."), 409
    return jsonify(entry=entry), 201


@api.delete("/moods/<entry_id>")
def remove_mood(entry_id):
    if not repository.delete_mood(entry_id):
        abort(404, description="Mood entry not found.")
    return "", 204


@api.get("/assessments")
def get_assessments():
    return jsonify(results=repository.list_assessments())


@api.post("/assessments")
def post_assessment():
    score = validate_assessment_payload(json_object())
    return jsonify(result=repository.create_assessment(score)), 201


@api.get("/breathing-sessions")
def get_breathing_sessions():
    return jsonify(count=repository.count_breathing_sessions())


@api.post("/breathing-sessions")
def post_breathing_session():
    duration = validate_breathing_payload(json_object())
    session = repository.create_breathing_session(duration)
    return jsonify(session=session, count=repository.count_breathing_sessions()), 201


@api.get("/courses")
def get_courses():
    category = request.args.get("category")
    categories = repository.list_course_categories()
    if category and category not in categories:
        abort(400, description="Choose a course category from the available list.")
    return jsonify(courses=repository.list_courses(category))


@api.get("/bookmarks")
def get_bookmarks():
    return jsonify(course_ids=repository.list_bookmarks())


@api.put("/bookmarks/<course_id>")
def put_bookmark(course_id):
    if not repository.course_exists(course_id):
        abort(404, description="Course not found.")
    repository.add_bookmark(course_id)
    return jsonify(course_ids=repository.list_bookmarks())


@api.delete("/bookmarks/<course_id>")
def delete_bookmark(course_id):
    repository.remove_bookmark(course_id)
    return "", 204


@api.get("/availability")
def get_availability():
    booking_date = request.args.get("date")
    if not booking_date:
        abort(400, description="A demo date is required.")
    try:
        parsed_date = date.fromisoformat(booking_date)
    except ValueError:
        abort(400, description="The demo date must use YYYY-MM-DD format.")
    if parsed_date.isoformat() != booking_date:
        abort(400, description="The demo date must use YYYY-MM-DD format.")
    today = date.today()
    if parsed_date < today or parsed_date > today + timedelta(days=30):
        abort(400, description="Choose a date within the next 30 days.")
    return jsonify(slots=repository.get_available_slots(booking_date, DEMO_SLOTS))


@api.get("/bookings")
def get_bookings():
    return jsonify(bookings=repository.list_bookings())


@api.post("/bookings")
def post_booking():
    values = validate_booking_payload(json_object())
    booking = repository.create_booking(values)
    if booking is None:
        return jsonify(error="That fictional demo slot has already been booked."), 409
    return jsonify(booking=booking), 201

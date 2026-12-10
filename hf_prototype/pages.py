from datetime import date, timedelta

from flask import render_template

from . import repository


def home():
    return render_template("index.html")


def mood_tracker():
    return render_template("mood.html")


def assessment():
    return render_template("assessment.html")


def breathing():
    return render_template("breathing.html")


def courses():
    return render_template(
        "courses.html",
        courses=repository.list_courses(),
        categories=repository.list_course_categories(),
    )


def booking():
    today = date.today()
    return render_template(
        "booking.html",
        min_date=today.isoformat(),
        max_date=(today + timedelta(days=30)).isoformat(),
    )


def register_page_routes(app):
    app.add_url_rule("/", endpoint="home", view_func=home)
    app.add_url_rule("/mood", endpoint="mood_tracker", view_func=mood_tracker)
    app.add_url_rule("/assessment", endpoint="assessment", view_func=assessment)
    app.add_url_rule("/breathing", endpoint="breathing", view_func=breathing)
    app.add_url_rule("/courses", endpoint="courses", view_func=courses)
    app.add_url_rule("/booking", endpoint="booking", view_func=booking)

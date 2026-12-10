# HappinessFactors — Local Wellness Prototype

A responsive, local-first mental wellness prototype inspired by HappinessFactors’ focus on personal and workplace wellbeing. It demonstrates mood check-ins, a self-reflection assessment, guided breathing, learning resources, and fictional demo bookings. It is not a medical product or a production appointment service.

## Features

- **Mood tracker:** record a mood, review previous entries, delete entries, and view a seven-day chart. Optional reflections are encrypted in the browser before storage.
- **Wellness assessment:** complete a short self-reflection questionnaire and save the resulting score. It is not a medical diagnosis.
- **Guided breathing:** run a timed breathing exercise and record completed sessions.
- **Courses and resources:** browse and filter the seeded learning catalog, then bookmark or remove courses.
- **Demo booking:** select a fictional session type, date, and available time. The database prevents two bookings for the same date and time. No real appointment or notification is created.

## Requirements

- Python 3.9 or newer
- An internet connection to load Chart.js from jsDelivr for the mood chart. Other app features remain available if the library cannot load; the chart page shows a fallback message.

The backend uses Flask and SQLite. The frontend uses HTML, CSS, JavaScript, and Chart.js; no JavaScript package installation is required.

## Install and run

From the project directory, create and activate a virtual environment, install Flask, and start the local server.

### Windows PowerShell

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

### macOS or Linux

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000). The server binds to the local machine and runs with Flask debug mode disabled.

## Database

On first launch, the app creates the SQLite database at `instance/happinessfactors.sqlite3` and seeds the course catalog and one local prototype profile. The `instance/` directory is ignored by Git.

To use a different database file, set `HAPPINESSFACTORS_DATABASE` before starting the app:

```powershell
# Windows PowerShell
$env:HAPPINESSFACTORS_DATABASE = "C:\path\to\happinessfactors.sqlite3"
python app.py
```

```sh
# macOS or Linux
export HAPPINESSFACTORS_DATABASE="/path/to/happinessfactors.sqlite3"
python app.py
```

The prototype has no login or multi-user support: all app users share the same local profile and database. Data saved in browser storage by earlier frontend-only versions is not automatically imported into SQLite.

## Tests

Run the API, database, and page integration tests from the project directory:

```sh
python -m unittest discover -v
```

Tests create temporary SQLite databases and do not write test records to the normal `instance/` database.

## Privacy and demo limitations

- Mood reflections are encrypted in the browser using AES-GCM before they are sent to the server. A passphrase of at least 12 characters derives the encryption key through PBKDF2. The passphrase is held only in page memory and is not saved by the app.
- If you forget the passphrase, encrypted reflections cannot be recovered. The local database stores the ciphertext, salt, and initialization vector, not reflection text.
- Assessment answers are not persisted; only the resulting score and timestamp are stored.
- Booking details are saved locally for demonstration and use fictional availability. Do not enter real names, email addresses, or other personal information. No calendar, email, or external booking service is connected.
- This single-profile prototype has basic validation and browser security headers, but is not designed or reviewed for deployment as a public service or for storing real sensitive information.
- Wellness content is for general reflection only, not medical advice, diagnosis, or treatment.

## Routes

| Page | Path |
| --- | --- |
| Home | `/` |
| Mood tracker | `/mood` |
| Wellness assessment | `/assessment` |
| Guided breathing | `/breathing` |
| Courses | `/courses` |
| Demo booking | `/booking` |

JSON endpoints are grouped under `/api/`: moods, assessments, breathing sessions, courses, bookmarks, availability, and bookings. Invalid API requests return a JSON error response; duplicate demo booking slots return HTTP `409 Conflict`.

## Project layout

```text
app.py                  Local Flask entry point
hf_prototype/           Flask app factory, API, SQLite schema, repository, validation
templates/              Jinja page templates
static/css/             Responsive design system
static/js/              Navigation and feature interactions
tests/                  Flask and SQLite integration tests
requirements.txt        Python dependencies
```

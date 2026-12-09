# Agent Trio — Event Planner

A Flask event-planning app where three agents collaborate:
- **Mastermind** breaks the event into workstreams.
- **Workhorse** creates the schedule, budget and checklist.
- **Devil's Advocate** reviews risks and budget consistency.

## Features
- OLED-style dark theme by default, with animated light/dark switching.
- Step-by-step event intake with animated slide transitions and Back navigation.
- An intake assistant asks relevant follow-up questions for missing details (venue capacity, day/night timing, duration, indoor/outdoor, catering, etc.).
- Exports the generated plan as Markdown, HTML, Word-compatible `.doc`, or PDF via the browser print dialog.

## Flow
1. **/** - step-by-step brief wizard. *Build my plan* opens **/plan** (Back returns to the wizard).
2. **/plan** - live orchestration view (Mastermind, Workhorse, Devil's Advocate, optional revision, final check, with timings and an activity log streamed from `/api/plan/stream`). When finished it switches to the full-width plan.
3. Header: **Share** and **Export** dropdowns (export: PDF, Word, Markdown, HTML, CSV, TXT, JSON; share: view link, edit link, WhatsApp, email, device share sheet, manage access).
4. On the plan: **Copy**, **Edit brief** (back to the wizard, prefilled) and **Ask or update** - ask a question about the plan, or tell it to add/change things and the plan is revised (`/api/plan/ask`).

## Setup
1. Install Python 3.10+.
2. Install dependencies: `pip install -r requirements.txt`
3. Copy `.env.example` to `.env` and add your OpenRouter API key.
4. Optionally set `OPENROUTER_MODEL` in `.env`.
5. Run: `python app.py`
6. Open `http://127.0.0.1:5000`.

## Deploying (Render etc.)
The app binds `0.0.0.0:$PORT` and runs with debug off, so `python app.py` works as the start command. Recommended: Start command `gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 300` (the plan takes several model calls, so keep the timeout high). Set `OPENROUTER_API_KEY` in the service environment variables. Use `FLASK_DEBUG=1` locally only.

## Sharing
The **Share** button (on the results page) creates two unguessable links stored in SQLite (`DATA_DIR/shares.db`):
- **Write link** `/share/<uuid>` - view everything, edit the brief, regenerate the plan, tick the checklist, manage sharing.
- **Read link** `/share/<uuid>` - view + export only. It works only while **Make public** is on.
"Reset links" invalidates both; "Stop sharing" deletes the share.
**On Render:** the free filesystem is wiped on every deploy/restart. Add a Persistent Disk (paid) mounted at e.g. `/var/data` and set `DATA_DIR=/var/data`, otherwise shared links will disappear. Run a single instance (SQLite).

## Debugging
Open `http://127.0.0.1:5000/debug` to submit test data and see every agent call (request, raw model reply, HTTP status, timing, parse result) plus any errors/tracebacks. Real runs from the main app also show up under *Recent runs*. Set `ENABLE_DEBUG_ROUTE=0` to disable.

Generated budgets and supplier details are estimates and are not independently verified. PDF export opens a print-ready page; choose **Save as PDF** in the browser print dialog.

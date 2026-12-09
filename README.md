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

## Setup
1. Install Python 3.10+.
2. Install dependencies: `pip install -r requirements.txt`
3. Copy `.env.example` to `.env` and add your OpenRouter API key.
4. Optionally set `OPENROUTER_MODEL` in `.env`.
5. Run: `python app.py`
6. Open `http://127.0.0.1:5000`.

Generated budgets and supplier details are estimates and are not independently verified. PDF export opens a print-ready page; choose **Save as PDF** in the browser print dialog.

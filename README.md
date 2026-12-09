# Agent Trio — AI Event Planner

A small Flask web app implementing the PromptWars x Syntax Squad brief:
- **Mastermind** breaks the event into workstreams.
- **Workhorse** creates the schedule, budget split and checklist.
- **Devil's Advocate** reviews the plan and can send it back for one revision.
- Python independently totals the budget and flags over/under-allocation.

## Requirements
- Python 3.10+
- An OpenRouter API key
- Internet connection

## Run locally

### Windows (PowerShell)
```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
notepad .env
```

### Linux / macOS
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
nano .env
```

Put your OpenRouter key in `.env`. Keep this file private and never commit it.
The default model is `openrouter/free`. You can change `OPENROUTER_MODEL` to an exact model ID from OpenRouter, such as a model slug ending in `:free`.

Start the server:
```bash
python app.py
```
Open http://127.0.0.1:5000

## Notes
- This is a hackathon MVP, not a real vendor-booking or venue-verification system.
- AI-generated prices are estimates. Confirm quotes with vendors before spending.
- The app uses three sequential agent calls, plus up to two calls for revision and final review.
- Free model availability and rate limits depend on OpenRouter and the selected provider.
- The API key stays on the backend; it is not sent to the browser.

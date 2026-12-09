<p align="center">
  <img src="assets/logo.png" alt="Agent Trio logo" width="96" style="border-radius: 22px;" />
</p>

<h1 align="center">Agent Trio - Event Planner</h1>

<p align="center">
  <strong>Three AI agents. One event. Zero chaos.</strong><br>
  <em>PromptWars × Syntax Squad</em> · Built for Google for Developers · Build with AI
</p>

<p align="center">
  <a href="#features"><img src="https://img.shields.io/badge/Features-Complete-00C853?style=for-the-badge&logo=checkmarx&logoColor=white" alt="Features"></a>
  <a href="#tech-stack"><img src="https://img.shields.io/badge/Stack-Flask%20%7C%20OpenRouter-4285F4?style=for-the-badge&logo=google&logoColor=white" alt="Stack"></a>
  <a href="#setup"><img src="https://img.shields.io/badge/Setup-One%20Command-FF6D00?style=for-the-badge&logo=python&logoColor=white" alt="Setup"></a>
  <a href="#sharing"><img src="https://img.shields.io/badge/Sharing-Live%20Links-9C27B0?style=for-the-badge&logo=sharethis&logoColor=white" alt="Sharing"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.10+-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python">
  <img src="https://img.shields.io/badge/Flask-3.0+-000000?style=flat-square&logo=flask&logoColor=white" alt="Flask">
  <img src="https://img.shields.io/badge/OpenRouter-LLM-7B61FF?style=flat-square&logo=openai&logoColor=white" alt="OpenRouter">
  <img src="https://img.shields.io/badge/Theme-OLED%20Dark%20%2B%20Light-111111?style=flat-square&logo=css3&logoColor=white" alt="Theme">
  <img src="https://img.shields.io/badge/Export-PDF%20%7C%20Word%20%7C%20MD%20%7C%20HTML%20%7C%20CSV%20%7C%20JSON-0D47A1?style=flat-square&logo=export&logoColor=white" alt="Export">
  <img src="https://img.shields.io/badge/Streaming-Live%20Orchestration-00BCD4?style=flat-square&logo=apachekafka&logoColor=white" alt="Streaming">
  <img src="https://img.shields.io/badge/License-Project-lightgrey?style=flat-square" alt="License">
</p>

<p align="center">
  <img src="assets/banner.png" alt="PromptWars × Syntax Squad - Google for Developers Build with AI" width="100%" style="border-radius: 12px; max-width: 960px;" />
</p>

---

## Overview

**Agent Trio** is an AI-assisted event planning application where three specialized agents collaborate in real time:

| Agent | Role | What it does |
|-------|------|--------------|
| **Mastermind** | Strategist | Breaks the event into clear workstreams, tasks, owners and dependencies |
| **Workhorse** | Executor | Builds the full schedule, budget breakdown, supplier notes and action checklist |
| **Devil's Advocate** | Reviewer | Stress-tests the plan for budget errors, schedule conflicts, missing risks and feasibility |

The agents run in sequence (with optional revision loops), stream progress live to the browser, and produce a polished, exportable plan you can share with your team.

> Built as part of **PromptWars × Syntax Squad** under Google for Developers - *An AI assisted building and prompting to create solutions around given challenge* · **learn.build.grow**

---

## Features

### Core Planning Pipeline
- **Three-agent orchestration** - Mastermind → Workhorse → Devil’s Advocate (with automatic revision + final review when issues are found)
- **Live streaming progress** - Real-time activity log, timings and agent status via `/api/plan/stream` (NDJSON)
- **Intelligent intake assistant** - After the basic brief, an AI asks only the missing high-value questions (venue type, catering, format, equipment, etc.)
- **Interactive wizard** - Multi-step form with animated page transitions, progress bar, live brief preview and Back navigation
- **Ask / Update loop** - Chat with the plan: ask questions or request changes; the plan is revised and re-reviewed on the fly

### Beautiful UI / UX
- **OLED-first dark theme** by default with smooth animated light/dark mode toggle
- Polished agent cards with custom SVG icons (Mastermind, Workhorse, Devil)
- Smooth slide transitions between wizard steps
- Responsive layout that works on desktop and mobile
- Checklist with persistent tick state (localStorage + share sync)

### Export Everything
Every section (overview, schedule, budget, checklist, tasks, review, assumptions) has its own **Export** menu plus a checkbox. Pick a format, then download **only that section**, **only the checklist** (with done / not-done state), **the sections you ticked**, **everything in one file**, or **one file per section as a .zip**. A *Select all* bar and the left file tree drive the same selection.

Formats:
- **PDF** (via browser print dialog - print-ready layout)
- **Word-compatible `.doc`**
- **Markdown**
- **HTML**
- **CSV**
- **TXT**
- **JSON**

### Powerful Sharing System
- Generate unguessable **write** and **read** links stored in SQLite
- **Write link** - full control: view, edit brief, regenerate plan, tick checklist, manage access
- **Read link** - view + export only (enabled when “Make public” is on)
- WhatsApp / Email / native device share sheet
- Reset links or stop sharing at any time
- Share pages support the same Ask/Update and regeneration flows for collaborators

### Developer & Ops Friendly
- Full **debug console** at `/debug` - inspect every agent call (prompt, raw reply, status, timing, parse result) + recent runs
- Clean separation of traces for real runs vs debug runs
- Ready for Render / any WSGI host (Procfile + gunicorn recommended)
- Environment-driven config (API key, model, data directory, debug toggle)

---

## Flow

```
1. /          → Step-by-step event brief wizard
                (type, date, guests, budget, location, notes)
                → Optional AI follow-up questions
                → “Build my plan” → /plan

2. /plan      → Live orchestration view
                Mastermind → Workhorse → Devil’s Advocate
                (+ optional revision loop)
                → Full plan appears with schedule, budget, checklist, tasks

3. Results    → Header actions:
                • Share  → write/read links, WhatsApp, email, manage access
                • Export → PDF · Word · Markdown · HTML · CSV · TXT · JSON
                • Copy plan
                • Edit brief (returns to wizard, pre-filled)
                • Ask or update (chat to revise the plan)
```

---

## Screenshots

<p align="center">
  <img src="assets/event-details-page.png" alt="Event details wizard" width="100%" style="border-radius: 12px; max-width: 960px;" />
  <br>
  <em>Step-by-step event brief wizard</em>
</p>

<p align="center">
  <img src="assets/orchestration-page.png" alt="Live agent orchestration" width="100%" style="border-radius: 12px; max-width: 960px;" />
  <br>
  <em>Live orchestration - Mastermind, Workhorse &amp; Devil’s Advocate</em>
</p>

<p align="center">
  <img src="assets/plan-ready-page.png" alt="Plan ready with exports and sharing" width="100%" style="border-radius: 12px; max-width: 960px;" />
  <br>
  <em>The finished, exportable and shareable plan</em>
</p>

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Backend | Python 3.10+, Flask 3, Gunicorn |
| LLM | OpenRouter (any compatible model) |
| Frontend | Vanilla JS, modern CSS (no framework bloat) |
| Storage | SQLite (shares + checklist state) |
| Streaming | Server-Sent style NDJSON over fetch |
| Deploy | Render-ready (ProxyFix, $PORT, persistent disk support) |

---

## Setup

```bash
# 1. Clone / unzip the project
cd agent_trio_event_planner

# 2. Create virtualenv (recommended)
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Configure
cp .env.example .env
# Edit .env and set:
#   OPENROUTER_API_KEY=sk-or-...
#   OPENROUTER_MODEL=openrouter/free   # or any model you prefer
#   ENABLE_DEBUG_ROUTE=0               # /debug is OFF unless set to 1
#   DATA_DIR=                          # optional custom data path

# 5. Run
python app.py
# → http://127.0.0.1:5000
```

### Production (Render / similar)

```bash
# Start command (recommended)
gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 300
```

- Set `OPENROUTER_API_KEY` (and optionally `OPENROUTER_MODEL`) in the service environment.
- For persistent shared links on free-tier platforms that wipe the filesystem, mount a Persistent Disk and set `DATA_DIR=/var/data` (or similar).
- Keep a single instance when using SQLite.

---

## Project Structure

```
├── app.py                 # Flask app, agents, streaming, sharing, debug
├── requirements.txt
├── Procfile
├── .env.example
├── README.md
├── assets/
│   ├── banner.png                    # Project banner (PromptWars × Syntax Squad)
│   ├── logo.png                      # App logo (also used as favicon)
│   ├── event-details-page.png        # Screenshot: event brief wizard
│   ├── orchestration-page.png        # Screenshot: live orchestration view
│   └── plan-ready-page.png           # Screenshot: finished plan / results
├── static/
│   ├── logo.png           # Header logo
│   ├── favicon.png        # Browser favicon / apple-touch-icon
│   ├── style.css          # OLED dark + light themes, animations
│   ├── app.js             # Wizard + intake flow
│   ├── plan.js            # Orchestration + results UI
│   ├── share.js           # Share page logic
│   ├── menus.js           # Dropdown plumbing, Share menu, Ask/Update drawer, file tree
│   ├── export.js          # Section models, per-section export menus, selection, zip writer
│   ├── common.js          # Shared helpers, markdown, checklist, share UI
│   └── agents/            # SVG icons for the three agents
└── templates/
    ├── index.html         # Brief wizard
    ├── plan.html          # Live plan + results
    ├── share.html         # Shared plan view
    ├── debug.html         # Agent call inspector
    └── _*.html            # Partials (top bar, loading, results, modals…)
```

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENROUTER_API_KEY` | - | **Required.** Your OpenRouter API key |
| `OPENROUTER_MODEL` | `openrouter/free` | Model ID to use for all agents |
| `ENABLE_DEBUG_ROUTE` | `0` | Set to `1` to enable `/debug` (never in production: it shows prompts, raw replies and user input) |
| `JSON_MODE` | `0` | Set to `1` to send `response_format=json_object` (the chosen model must support it) |
| `MAX_TOKENS` | `4096` | Cap per agent reply; truncated replies are detected and retried once |
| `LLM_RATE_PER_HOUR` | `60` | Weighted per-IP budget for endpoints that call the model (a full plan costs 4) |
| `APP_URL` | `http://localhost:5000` | Sent to OpenRouter as `HTTP-Referer` |
| `DATA_DIR` | temp dir | Directory for `shares.db` (use persistent path in production) |

---

## Debugging

Open **http://127.0.0.1:5000/debug** to:

- Submit test briefs and watch every agent call
- See request payload, raw model reply, HTTP status, timing and JSON parse result
- Browse recent real runs from the main app

The route is disabled unless `ENABLE_DEBUG_ROUTE=1`.

---

## Notes & Limitations

- Generated budgets, supplier suggestions and timelines are **AI estimates** - always verify critical numbers.
- PDF export uses the browser’s print dialog (“Save as PDF”).
- Free-tier filesystems (e.g. Render free) are ephemeral; use a persistent disk + `DATA_DIR` if you need durable share links.
- Rate limits and model quality depend on the OpenRouter model you choose.

---

## Credits

**PromptWars × Syntax Squad**  
Google for Developers · Build with AI · *learn.build.grow*

Three agents. One mission. Plan the event. Catch the chaos.

---

<p align="center">
  <img src="https://img.shields.io/badge/Made%20with-Flask%20%2B%20OpenRouter-black?style=for-the-badge" alt="Made with">
  <img src="https://img.shields.io/badge/Theme-OLED%20Dark-111111?style=for-the-badge" alt="OLED">
  <img src="https://img.shields.io/badge/Agents-3-blueviolet?style=for-the-badge" alt="Agents">
</p>

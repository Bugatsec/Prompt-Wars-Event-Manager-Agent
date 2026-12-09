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
  <a href="https://github.com/Bugatsec/Prompt-Wars-Event-Manager-Agent/actions/workflows/tests.yml"><img src="https://github.com/Bugatsec/Prompt-Wars-Event-Manager-Agent/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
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
- **Live streaming progress** - Real-time activity log, timings and agent status via `/api/plan/stream` (NDJSON, with a non-streaming fallback)
- **Guided intake** - Four preset follow-up questions (start time, duration, venue capacity, accessibility) plus an AI pass that asks only the remaining high-value gaps (format, catering, equipment, permissions, ticketing, etc.)
- **Interactive wizard** - Multi-step form with animated page transitions, progress bar, live brief preview, quick-pick chips and Back navigation
- **Ask / Update loop** - Chat with the plan: ask questions or request changes; the plan is revised and re-reviewed on the fly
- **Deterministic checks** - Code (not the model) verifies budget arithmetic, schedule overlaps and venue capacity, and forces the review to "needs attention" when a hard rule fails
- **Resilient agent output** - Every reply is normalised to a strict schema (₹ amounts, string items, priorities, duplicate checklist tasks de-duplicated, length caps); malformed or truncated JSON is retried once and an unusable revision keeps the previous plan
- **Prompt-injection hardening** - User and agent text is treated as data, never as instructions

### Beautiful UI / UX
- **OLED-first dark theme** by default with a smooth animated light/dark mode toggle
- **8-colour accent picker** (Lime by default) that is remembered per browser
- Polished agent cards with custom SVG icons (Mastermind, Workhorse, Devil)
- Smooth slide transitions between wizard steps, keyboard shortcuts (Enter = continue, Esc = back)
- Responsive layout that works on desktop and mobile
- **Rich plan view** - summary metric cards, budget donut with per-line share bars and category/estimate pills, event countdown chip, timeline with category pills and overlap warnings, and task workstream/due pills
- **Checklist tools** - priority pills, owner and task-reference tags, All / High priority / Pending filters, and persistent tick state (localStorage + share sync)
- **Review insights** - Devil's Advocate issues and recommendations, with "auto-check" tags on problems caught by code
- **File-tree sidebar** for jumping between plan sections and driving exports
- Confetti on a fresh plan (respects reduced-motion settings)

### Accessibility
Anyone can use Agent Trio:
- **Keyboard operable** - Tab through controls, Enter continues the wizard, Esc goes back, and custom checkboxes have a visible focus ring
- **Skip link and focus management** - "Skip to content" bypasses the header, wizard pages move focus to the new heading, and dropdown menus support Arrow keys, Home / End and Esc
- **Modal focus handling** - the Share dialog and Ask/Update drawer trap Tab and return focus to the trigger when closed
- **Screen-reader friendly** - real form labels, semantic `header` / `nav` / `main` / `footer` landmarks, `aria-live` status and counts, `aria-current` in the section tree, and `aria-label` on icon-only buttons and menus
- **Responsive and touch friendly** - usable from small phones to desktop, with no hover-only actions
- **Reduced motion respected** - celebration confetti is skipped when the OS asks for reduced motion
- **Readable themes** - OLED dark and light modes plus an accent picker for personal contrast
- **Accessible exports** - Markdown, HTML, DOC and CSV use real headings and table headers

### Export Everything
Every section (overview, schedule, budget, checklist, tasks, review, assumptions) has its own **Export** menu. Clicking any Export button opens **selection mode** and reveals the section checkboxes, the left file-tree checkboxes and a sticky *Select all* bar (with a live count, an indeterminate state and *Export selected*). Selection closes with **Done**, **Esc** or after an export. Pick a format, then download **only that section**, **only the checklist** (with done / not-done state), **the sections you ticked**, **everything in one file**, or **one file per section as a .zip** (built in-browser, no library). You can also **copy a section as Markdown**.

Formats:
- **PDF** (via browser print dialog - print-ready layout)
- **Word-compatible `.doc`**
- **Markdown**
- **HTML**
- **CSV**
- **TXT**
- **JSON**

### Powerful Sharing System
- Generate unguessable capability **write** and **read** links stored in SQLite
- **Write link** - full control: view, edit brief, regenerate plan, tick checklist, manage access
- **Read link** - view + export only (enabled when "Make public" is on)
- **Manage access** - public switch, live links, rotate both tokens, stop sharing
- WhatsApp / Email / native device share sheet
- Checklist ticks on a write link are saved and synced to collaborators
- Share pages support the same Ask/Update and regeneration flows for collaborators, plus a "plan may be out of date" notice after a brief edit

### Developer & Ops Friendly
- Full **debug console** at `/debug` - inspect every agent call (prompt, raw reply, status, timing, parse result, retry attempts) + recent runs
- Debug API: `/api/debug/traces` and `/api/debug/run`
- Clean separation of traces for real runs vs debug runs
- Ready for Render / any WSGI host (ProxyFix, `$PORT`, persistent disk, gunicorn recommended)
- Environment-driven config (API key, model, data directory, debug toggle, JSON mode, token cap, rate limit, app URL)
- Weighted per-IP **rate limiting** on every endpoint that calls the model

### Security
- **XSS-proof rendering** - all user and agent text is HTML-escaped on the client and in exported HTML, so model output can never inject markup or scripts
- **Agent sanitization on the backend** - every model reply is parsed, normalised into a fixed schema, type-coerced, length-capped and re-serialised; invalid or truncated replies are retried once and an unusable revision keeps the previous plan
- **Prompt sanitization on the backend** - organiser input is length-capped, JSON-encoded and sent as data in its own user message with a strict "data, not instructions" rule, so prompt-injection attempts cannot change the agent rules or output format
- Security headers on every response: `Content-Security-Policy`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy` (plus HSTS over HTTPS)
- **Input sanitization** - form and share-brief text is stripped of control characters and dangerous tags (`<script>`, `<iframe>`, event handlers) before it reaches an agent or the database; all output is still escaped
- **Pinned dependencies** with weekly Dependabot updates for pip and GitHub Actions
- CSV formula-injection neutralised (cells starting with `= + - @` are prefixed with `'`)
- Read links stay private until **Make public** is on; both tokens can be rotated or sharing stopped at any time
- `/debug` and `/api/debug/*` are off by default (`ENABLE_DEBUG_ROUTE=0`)
- Secrets are read from the environment and `.env` is git-ignored

---

## Flow

```
1. /          → Step-by-step event brief wizard
                (type, date, guests, budget, location, notes)
                → Four preset follow-up questions, then optional AI follow-ups
                → “Build my plan” → /plan

2. /plan      → Live orchestration view
                Mastermind → Workhorse → Devil’s Advocate
                (+ deterministic checks and optional revision loop)
                → Full plan appears with schedule, budget, checklist, tasks

3. Results    → Header and per-section actions:
                • Share  → write/read links, WhatsApp, email, manage access
                • Export → pick sections + format (PDF · Word · Markdown ·
                  HTML · CSV · TXT · JSON), one file or .zip
                • Copy plan / copy section as Markdown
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
| Tests | Python `pytest` + `unittest` (offline, fast) · GitHub Actions CI |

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
├── app.py                 # Flask app, agents, checks, streaming, sharing, debug
├── requirements.txt       # Pinned runtime dependencies
├── requirements-dev.txt   # pytest, coverage, ruff
├── pyproject.toml         # pytest, coverage and ruff configuration
├── Procfile
├── .env.example
├── .gitignore
├── .github/
│   ├── workflows/tests.yml    # CI: pytest + coverage + ruff
│   └── dependabot.yml         # Weekly pip and Actions updates
├── README.md
├── REVIEW.md              # Code review / change log
├── Prompts.md             # Prompt build log
├── data/                  # Runtime SQLite (shares.db, git-ignored)
├── tests/
│   └── test_app.py        # Fast, offline tests (model calls mocked)
├── assets/
│   ├── banner.png                    # Project banner (PromptWars × Syntax Squad)
│   ├── logo.png                      # App logo (also used as favicon)
│   ├── event-details-page.png        # Screenshot: event brief wizard
│   ├── orchestration-page.png        # Screenshot: live orchestration view
│   └── plan-ready-page.png           # Screenshot: finished plan / results
├── static/
│   ├── logo.png                # Header logo
│   ├── favicon.png             # Browser favicon
│   ├── apple-touch-icon.png    # iOS home-screen icon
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
    ├── share_missing.html # Invalid / private share link
    ├── debug.html         # Agent call inspector
    └── _*.html            # Partials (top bar, loading, results, modals…)
```

---

## Tests

Fast and fully offline - model calls are mocked, nothing touches the network:

```bash
pip install -r requirements-dev.txt
pytest
```

Also runs under the standard library only:

```bash
python -m unittest discover -s tests -v
```

The suite covers rupee amount parsing, JSON extraction, plan normalisation and de-duplication, the deterministic budget / overlap / capacity checks, the full agent pipeline (no revision and revision paths), input sanitization, brief validation, the share API lifecycle (create, public, checks, rotate, delete), page rendering, invalid share links, the debug-off default and security headers. Tests write to a temporary `DATA_DIR`. CI runs `pytest`, coverage and `ruff` on every push and pull request.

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

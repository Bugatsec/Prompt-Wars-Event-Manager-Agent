import os, json, time, uuid, traceback
from collections import deque
from contextvars import ContextVar
from datetime import datetime, timezone
from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
import requests

load_dotenv()
app = Flask(__name__)
API_KEY = os.getenv("OPENROUTER_API_KEY", "").strip()
MODEL = os.getenv("OPENROUTER_MODEL", "openrouter/free").strip()
API_URL = "https://openrouter.ai/api/v1/chat/completions"
DEBUG_ROUTE = os.getenv("ENABLE_DEBUG_ROUTE", "1") != "0"

# ---------------------------------------------------------------- tracing
TRACES = deque(maxlen=30)            # most recent runs (real usage + /debug runs)
_current_trace = ContextVar("trace", default=None)


class Trace:
    """Records every agent call, timing, raw response and error of one request."""
    def __init__(self, kind, input_data):
        self.id = uuid.uuid4().hex[:8]
        self.kind = kind
        self.started = datetime.now(timezone.utc).isoformat(timespec="seconds")
        self._t0 = time.perf_counter()
        self.input = input_data
        self.steps = []
        self.status = "running"
        self.error = None
        self.traceback = None
        self.result = None
        self.elapsed_ms = None
        TRACES.appendleft(self)

    def step(self, **kw):
        kw["at_ms"] = int((time.perf_counter() - self._t0) * 1000)
        self.steps.append(kw)
        return kw

    def note(self, label, **kw):
        self.step(type="note", label=label, **kw)

    def fail(self, exc):
        self.status = "error"
        self.error = f"{type(exc).__name__}: {exc}"
        self.traceback = traceback.format_exc()

    def finish(self):
        self.elapsed_ms = int((time.perf_counter() - self._t0) * 1000)
        if self.status == "running":
            self.status = "ok"

    def to_dict(self, full=True):
        d = {"id": self.id, "kind": self.kind, "started": self.started, "status": self.status,
             "error": self.error, "elapsed_ms": self.elapsed_ms, "step_count": len(self.steps),
             "model": MODEL, "api_key_set": bool(API_KEY)}
        if full:
            d.update(input=self.input, steps=self.steps, traceback=self.traceback, result=self.result)
        return d


def _trunc(s, n=8000):
    s = s if isinstance(s, str) else json.dumps(s, ensure_ascii=False, default=str)
    return s if len(s) <= n else s[:n] + f"\n... [truncated {len(s) - n} chars]"


def extract_json(content):
    """Parse model output as JSON, tolerating code fences / prose around the object."""
    content = content.strip()
    if content.startswith("```"):
        content = content.split("\n", 1)[-1]
        if content.rstrip().endswith("```"):
            content = content.rstrip()[:-3]
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        a, b = content.find("{"), content.rfind("}")
        if a != -1 and b > a:
            return json.loads(content[a:b + 1])
        raise


def ask_agent(role, instruction, payload, temperature=0.4):
    tr = _current_trace.get()
    step = tr.step(type="agent_call", agent=role, model=MODEL, temperature=temperature,
                   request=_trunc(payload)) if tr else {}
    t0 = time.perf_counter()
    try:
        if not API_KEY:
            raise RuntimeError("Missing OPENROUTER_API_KEY. Add your key to the .env file.")
        headers = {
            "Authorization": f"Bearer {API_KEY}",
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost:5000",
            "X-Title": "Agent Trio Event Planner"
        }
        body = {
            "model": MODEL,
            "temperature": temperature,
            "messages": [
                {"role": "system", "content": instruction + "\nReturn valid JSON only. Do not wrap it in markdown fences."},
                {"role": "user", "content": json.dumps(payload, ensure_ascii=False)}
            ]
        }
        r = requests.post(API_URL, headers=headers, json=body, timeout=120)
        step["http_status"] = r.status_code
        if not r.ok:
            step["raw_response"] = _trunc(r.text, 2000)
            raise RuntimeError(f"OpenRouter returned HTTP {r.status_code}: {r.text[:700]}")
        try:
            content = r.json()["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError, ValueError) as e:
            step["raw_response"] = _trunc(r.text, 4000)
            raise RuntimeError(f"Unexpected OpenRouter response shape ({type(e).__name__}): {r.text[:500]}")
        if not content or not str(content).strip():
            step["raw_response"] = _trunc(r.text, 4000)
            raise RuntimeError("The model returned an empty reply. Try again or switch OPENROUTER_MODEL.")
        step["raw_response"] = _trunc(content)
        try:
            parsed = extract_json(str(content))
        except json.JSONDecodeError as e:
            raise RuntimeError(f"{role}: model did not return valid JSON ({e}). Raw start: {str(content)[:300]!r}")
        if not isinstance(parsed, dict):
            raise RuntimeError(f"{role}: expected a JSON object but got {type(parsed).__name__}.")
        step["parsed"] = "ok"
        return parsed
    except Exception as e:
        step["error"] = f"{type(e).__name__}: {e}"
        raise
    finally:
        step["elapsed_ms"] = int((time.perf_counter() - t0) * 1000)


@app.get("/")
def home():
    return render_template("index.html", model=MODEL)


def do_clarify(data):
    if not isinstance(data, dict):
        return {"error": "Body must be a JSON object."}, 400
    required = ["event_type", "event_date", "budget", "guests"]
    if any(not data.get(k) for k in required):
        return {"error": "Please provide event type, date, budget and guest count."}, 400
    try:
        brief = {
            "event_type": str(data["event_type"])[:120],
            "event_date": str(data["event_date"])[:40],
            "budget": float(data["budget"]),
            "guests": int(data["guests"]),
            "location": str(data.get("location", ""))[:160],
            "notes": str(data.get("notes", ""))[:1200]
        }
        raw_answers = data.get("answers") if isinstance(data.get("answers"), dict) else {}
        already = {str(k)[:50]: str(v)[:300] for k, v in raw_answers.items() if str(v).strip()}
        result = ask_agent(
            "Event Intake Assistant",
            "You are a practical event-planning intake assistant. Identify only important missing details "
            "that would materially improve the plan. The organiser has ALREADY answered start time, duration, venue "
            "capacity and accessibility (see already_answered) - never ask about those again. Ask 0 to 4 concise "
            "questions about remaining gaps only, e.g. indoor/outdoor, catering, event format, equipment, permissions, "
            "entry/ticketing - skipping anything covered in the brief or already_answered. Return an empty list if nothing important is missing. "
            "Do not ask for sensitive personal information. Questions must be easy to answer. "
            "Return JSON: {questions:[{key,question,type,options,placeholder,required}]}. "
            "type must be one of text, select, number, time, textarea. For select include options as strings. "
            "Use stable short keys in snake_case. If very little is missing, return fewer questions.",
            {"event_brief": brief, "already_answered": already}
        )
        questions = (result.get("questions") or [])[:4]
        allowed = {"text", "select", "number", "time", "textarea"}
        clean = []
        for i, q in enumerate(questions):
            if not isinstance(q, dict) or not q.get("question"):
                continue
            key = str(q.get("key") or f"detail_{i+1}")[:50]
            if key in already:
                continue   # organiser already answered this one
            if any(c["key"] == key for c in clean):
                key = f"{key[:44]}_{i+1}"   # keys must be unique: the UI maps answers by key
            clean.append({
                "key": key,
                "question": str(q["question"])[:240],
                "type": q.get("type") if q.get("type") in allowed else "text",
                "options": [str(x)[:100] for x in (q.get("options") or [])[:10]],
                "placeholder": str(q.get("placeholder") or "Your answer")[:120],
                "required": bool(q.get("required", False))
            })
        return {"questions": clean}, 200
    except requests.Timeout:
        raise TimeoutError("The question-generation request timed out. Try again.")


def do_plan(data):
    if not isinstance(data, dict):
        return {"error": "Body must be a JSON object."}, 400
    required = ["event_type", "event_date", "budget", "guests"]
    if any(not data.get(k) for k in required):
        return {"error": "Please provide event type, date, budget and guest count."}, 400
    try:
        event = {
            "event_type": str(data["event_type"])[:120],
            "event_date": str(data["event_date"])[:40],
            "budget": float(data["budget"]),
            "guests": int(data["guests"]),
            "location": str(data.get("location", "Not specified"))[:160],
            "notes": str(data.get("notes", ""))[:1200],
            "additional_details": data.get("answers", {}) if isinstance(data.get("answers", {}), dict) else {},
            "currency": "INR"
        }
        if event["budget"] <= 0 or event["guests"] <= 0:
            return {"error": "Budget and guest count must be greater than zero."}, 400

        mastermind = ask_agent(
            "Mastermind",
            "You are Mastermind, the planning agent. Break the event into clear workstreams and dependencies. "
            "Use the additional details supplied by the organiser. Clearly flag unknowns rather than inventing them. "
            "Return JSON with keys: objectives (array), tasks (array of objects with id, task, owner, dependency). "
            "Do not invent confirmed vendors or prices.",
            {"event": event}
        )
        workhorse = ask_agent(
            "Workhorse",
            "You are Workhorse, the execution agent. Create a practical event plan from the event brief and task breakdown. "
            "Return JSON with keys: event_summary, schedule (array of objects with time, activity, duration, notes), "
            "budget (array of objects with item, amount, reason), checklist (array of objects with task, when, priority), "
            "assumptions (array). Budget amounts must be numeric INR. Ensure budget allocation does not exceed the given budget. "
            "Use realistic estimates and label uncertain estimates as estimates. Respect venue capacity, event timing, "
            "duration and other organiser answers when provided.",
            {"event": event, "mastermind_plan": mastermind}
        )
        review = ask_agent(
            "Devil's Advocate",
            "You are Devil's Advocate, a strict independent reviewer. Look for budget arithmetic errors, schedule overlaps, "
            "unrealistic assumptions, missing essentials and risks. Return JSON with keys: approved (boolean), "
            "issues (array of strings), risk_level (low/medium/high), recommendations (array of strings). "
            "Check that budget sums do not exceed the event budget. Do not approve merely to be agreeable.",
            {"event": event, "plan": workhorse}
        )
        revised = False
        if not review.get("approved", False) or review.get("issues"):
            workhorse = ask_agent(
                "Workhorse - revision",
                "Revise your previous event plan using the review. Fix issues where possible. Preserve the required JSON schema: "
                "event_summary, schedule, budget, checklist, assumptions. Return JSON only. Do not claim real-world verification.",
                {"event": event, "previous_plan": workhorse, "review": review}
            )
            revised = True
            review = ask_agent(
                "Devil's Advocate - final review",
                "Recheck this revised event plan. Return JSON with approved (boolean), issues (array), "
                "risk_level (low/medium/high), recommendations (array). Be strict.",
                {"event": event, "revised_plan": workhorse}
            )

        budget_items = workhorse.get("budget", [])
        try:
            budget_total = round(sum(float(x.get("amount", 0)) for x in budget_items), 2)
        except (TypeError, ValueError):
            budget_total = None
        local_checks = []
        if budget_total is not None and budget_total > event["budget"]:
            local_checks.append(f"Budget allocation exceeds the limit by ₹{budget_total-event['budget']:.2f}.")
        if budget_total is not None and budget_total < event["budget"]:
            local_checks.append(f"₹{event['budget']-budget_total:.2f} remains unallocated.")
        return {
            "event": event, "mastermind": mastermind, "plan": workhorse, "review": review,
            "revised": revised, "budget_total": budget_total, "local_checks": local_checks,
            "model": MODEL
        }, 200
    except requests.Timeout:
        raise TimeoutError("The model request timed out. Try again.")


def run_traced(kind, fn, data, trace=None):
    """Run fn(data) -> (body, status) with tracing. Returns (body, status, trace)."""
    tr = trace or Trace(kind, data)
    token = _current_trace.set(tr)
    try:
        body, code = fn(data)
        if code >= 400:
            tr.status, tr.error = "error", body.get("error")
        tr.result = body
        return body, code, tr
    except TimeoutError as e:
        tr.fail(e)
        return {"error": str(e)}, 504, tr
    except Exception as e:
        tr.fail(e)
        return {"error": str(e)}, 500, tr
    finally:
        _current_trace.reset(token)
        if trace is None:
            tr.finish()


@app.post("/api/clarify")
def clarify_event():
    body, code, _ = run_traced("clarify", do_clarify, request.get_json(force=True, silent=True))
    return jsonify(body), code


@app.post("/api/plan")
def create_plan():
    body, code, _ = run_traced("plan", do_plan, request.get_json(force=True, silent=True))
    return jsonify(body), code


# ---------------------------------------------------------------- /debug
@app.get("/debug")
def debug_page():
    if not DEBUG_ROUTE:
        return "Debug route disabled (ENABLE_DEBUG_ROUTE=0).", 404
    return render_template("debug.html", model=MODEL, api_key_set=bool(API_KEY))


@app.get("/api/debug/traces")
def debug_traces():
    if not DEBUG_ROUTE:
        return jsonify(error="disabled"), 404
    tid = request.args.get("id")
    if tid:
        t = next((t for t in TRACES if t.id == tid), None)
        return (jsonify(t.to_dict()), 200) if t else (jsonify(error="not found"), 404)
    return jsonify([t.to_dict(full=False) for t in TRACES])


@app.post("/api/debug/run")
def debug_run():
    """Submit test data. mode: clarify | plan | full (clarify then plan, same trace)."""
    if not DEBUG_ROUTE:
        return jsonify(error="disabled"), 404
    req = request.get_json(force=True, silent=True) or {}
    mode = req.get("mode", "full")
    brief = req.get("brief") or {}
    answers = req.get("answers") or {}
    tr = Trace(f"debug:{mode}", req)
    try:
        if mode in ("clarify", "full"):
            tr.note("POST /api/clarify (internal)", payload=brief)
            body, code, _ = run_traced("clarify", do_clarify, {**brief, "answers": answers}, trace=tr)
            tr.note(f"clarify finished with HTTP {code}", questions=len(body.get("questions", [])) if code == 200 else None)
            if code != 200 and tr.status != "error":
                tr.status, tr.error = "error", body.get("error")
            if mode == "full" and code == 200 and not answers:
                tr.note("No answers supplied; planning with answers={}", questions=body.get("questions"))
        if mode in ("plan", "full") and tr.status != "error":
            payload = {**brief, "answers": answers}
            tr.note("POST /api/plan (internal)", payload=payload)
            run_traced("plan", do_plan, payload, trace=tr)
    except Exception as e:
        tr.fail(e)
    tr.finish()
    return jsonify(tr.to_dict())


if __name__ == "__main__":
    # Hosting platforms (Render, Railway, Heroku...) inject PORT and need 0.0.0.0.
    # Debug/reloader stays OFF unless you opt in locally with FLASK_DEBUG=1.
    port = int(os.getenv("PORT", "5000"))
    host = os.getenv("HOST", "0.0.0.0")
    app.run(host=host, port=port, debug=os.getenv("FLASK_DEBUG", "0") == "1")

import os, json
from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv
import requests

load_dotenv()
app = Flask(__name__)
API_KEY = os.getenv("OPENROUTER_API_KEY", "").strip()
MODEL = os.getenv("OPENROUTER_MODEL", "openrouter/free").strip()
API_URL = "https://openrouter.ai/api/v1/chat/completions"


def ask_agent(role, instruction, payload, temperature=0.4):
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
    if not r.ok:
        raise RuntimeError(f"OpenRouter returned HTTP {r.status_code}: {r.text[:700]}")
    content = r.json()["choices"][0]["message"]["content"].strip()
    if content.startswith("```"):
        content = content.split("\n", 1)[-1]
        if content.endswith("```"):
            content = content[:-3]
    return json.loads(content)


@app.get("/")
def home():
    return render_template("index.html", model=MODEL)


@app.post("/api/clarify")
def clarify_event():
    data = request.get_json(force=True)
    required = ["event_type", "event_date", "budget", "guests"]
    if any(not data.get(k) for k in required):
        return jsonify(error="Please provide event type, date, budget and guest count."), 400
    try:
        brief = {
            "event_type": str(data["event_type"])[:120],
            "event_date": str(data["event_date"])[:40],
            "budget": float(data["budget"]),
            "guests": int(data["guests"]),
            "location": str(data.get("location", ""))[:160],
            "notes": str(data.get("notes", ""))[:1200]
        }
        result = ask_agent(
            "Event Intake Assistant",
            "You are a practical event-planning intake assistant. Identify only important missing details "
            "that would materially improve the plan. Ask 3 to 6 concise questions, skipping details already "
            "clearly answered in the brief. Consider venue/venue capacity, start time and whether the event is "
            "day or night, duration, indoor/outdoor, catering, event format and accessibility where relevant. "
            "Do not ask for sensitive personal information. Questions must be easy to answer. "
            "Return JSON: {questions:[{key,question,type,options,placeholder,required}]}. "
            "type must be one of text, select, number, time, textarea. For select include options as strings. "
            "Use stable short keys in snake_case. If very little is missing, return fewer questions.",
            {"event_brief": brief}
        )
        questions = result.get("questions", [])[:6]
        allowed = {"text", "select", "number", "time", "textarea"}
        clean = []
        for i, q in enumerate(questions):
            if not isinstance(q, dict) or not q.get("question"):
                continue
            clean.append({
                "key": str(q.get("key") or f"detail_{i+1}")[:50],
                "question": str(q["question"])[:240],
                "type": q.get("type") if q.get("type") in allowed else "text",
                "options": [str(x)[:100] for x in q.get("options", [])[:10]],
                "placeholder": str(q.get("placeholder") or "Your answer")[:120],
                "required": bool(q.get("required", False))
            })
        return jsonify(questions=clean)
    except requests.Timeout:
        return jsonify(error="The question-generation request timed out. Try again."), 504
    except Exception as e:
        return jsonify(error=str(e)), 500


@app.post("/api/plan")
def create_plan():
    data = request.get_json(force=True)
    required = ["event_type", "event_date", "budget", "guests"]
    if any(not data.get(k) for k in required):
        return jsonify(error="Please provide event type, date, budget and guest count."), 400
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
            return jsonify(error="Budget and guest count must be greater than zero."), 400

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
        return jsonify({
            "event": event, "mastermind": mastermind, "plan": workhorse, "review": review,
            "revised": revised, "budget_total": budget_total, "local_checks": local_checks,
            "model": MODEL
        })
    except requests.Timeout:
        return jsonify(error="The model request timed out. Try again."), 504
    except Exception as e:
        return jsonify(error=str(e)), 500


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)

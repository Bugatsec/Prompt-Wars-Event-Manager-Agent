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
    data = r.json()
    content = data["choices"][0]["message"]["content"]
    # tolerate accidental markdown fences
    content = content.strip()
    if content.startswith("```"):
        content = content.split("\n", 1)[-1]
        if content.endswith("```"):
            content = content[:-3]
    return json.loads(content)

@app.get("/")
def home():
    return render_template("index.html", model=MODEL)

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
            "currency": "INR"
        }
        if event["budget"] <= 0 or event["guests"] <= 0:
            return jsonify(error="Budget and guest count must be greater than zero."), 400

        mastermind = ask_agent(
            "Mastermind",
            "You are Mastermind, the planning agent. Break the event into clear workstreams and dependencies. "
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
            "Use realistic estimates and label uncertain estimates as estimates.",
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

        # Deterministic budget check, independent of model review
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

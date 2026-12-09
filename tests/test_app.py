"""Basic, fast, offline tests. No real model calls and no network access."""

import json
import os
import tempfile
import unittest
from unittest.mock import patch

os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="trio-tests-")
os.environ["ENABLE_DEBUG_ROUTE"] = "0"
os.environ["LLM_RATE_PER_HOUR"] = "1000"

import app as trio  # noqa: E402  (import after env is set)

PLAN_BLOB = {
    "event": {"event_type": "Workshop", "event_date": "2026-01-01", "budget": 1000, "guests": 10},
    "plan": {"event_summary": "Test", "schedule": [], "budget": [], "checklist": [], "assumptions": []},
    "mastermind": {"tasks": []},
    "review": {"approved": True, "issues": [], "risk_level": "low", "recommendations": []},
}


def fake_agent(role, instruction, payload, temperature=0.4):
    """Deterministic stand-in for the real LLM so the pipeline can be tested offline."""
    if role == "Mastermind":
        return {"objectives": ["Run a workshop"], "tasks": [{"id": "T1", "task": "Book room", "owner": "Ops"}]}
    if role == "Workhorse":
        return {
            "event_summary": "A one-day workshop",
            "schedule": [
                {"time": "10:00", "activity": "Setup", "duration": "1 hour", "notes": ""},
                {"time": "11:00", "activity": "Session", "duration": "2 hours", "notes": ""},
            ],
            "budget": [{"item": "Room", "amount": 900, "reason": "Hire"}],
            "checklist": [{"task": "Book room", "when": "T-7 days", "priority": "high"}],
            "assumptions": ["Venue is available"],
        }
    if role == "Devil's Advocate":
        return {"approved": True, "issues": [], "risk_level": "low", "recommendations": []}
    raise AssertionError(f"unexpected agent role: {role}")


def fixed_agent(role, instruction, payload, temperature=0.4):
    """Reviews fail once, then the revision and final review pass."""
    if role == "Mastermind":
        return {"objectives": ["Run a workshop"], "tasks": [{"id": "T1", "task": "Book room"}]}
    if role == "Workhorse":
        return {
            "event_summary": "Draft",
            "schedule": [{"time": "10:00", "activity": "Setup", "duration": "1 hour"}],
            "budget": [{"item": "Room", "amount": 500}],
            "checklist": [{"task": "Book room"}],
            "assumptions": [],
        }
    if role == "Devil's Advocate":
        return {"approved": False, "issues": ["Room is not booked"], "risk_level": "medium", "recommendations": []}
    if role == "Workhorse - revision":
        return {
            "event_summary": "Fixed",
            "schedule": [{"time": "10:00", "activity": "Setup", "duration": "1 hour"}],
            "budget": [{"item": "Room", "amount": 600}],
            "checklist": [{"task": "Book room"}],
            "assumptions": [],
        }
    if role == "Devil's Advocate - final review":
        return {"approved": True, "issues": [], "risk_level": "low", "recommendations": []}
    raise AssertionError(f"unexpected agent role: {role}")


class HelperTests(unittest.TestCase):
    def test_to_amount_parses_formatted_rupees(self):
        self.assertEqual(trio.to_amount("₹1,20,000"), 120000.0)
        self.assertEqual(trio.to_amount("5000.50"), 5000.5)
        self.assertEqual(trio.to_amount(None), 0.0)
        self.assertEqual(trio.to_amount("free"), 0.0)

    def test_extract_json_tolerates_fences_and_prose(self):
        self.assertEqual(trio.extract_json('```json\n{"a": 1}\n```'), {"a": 1})
        self.assertEqual(trio.extract_json('noise {"ok": true} tail'), {"ok": True})
        with self.assertRaises(json.JSONDecodeError):
            trio.extract_json("not json")

    def test_normalize_plan_coerces_and_dedupes(self):
        raw = {
            "event_summary": " Party ",
            "schedule": ["Setup", {"activity": "Doors", "time": "10:00"}],
            "budget": [{"item": "Food", "amount": "₹5,000"}, "Venue"],
            "checklist": ["Buy cake", {"task": "Buy cake", "priority": "URGENT"}, {"task": "", "priority": "high"}],
            "assumptions": [" A ", ""],
        }
        plan = trio.normalize_plan(raw)
        self.assertEqual(plan["event_summary"], "Party")
        self.assertEqual([x["activity"] for x in plan["schedule"]], ["Setup", "Doors"])
        self.assertEqual(plan["budget"][0]["amount"], 5000.0)
        self.assertEqual(plan["budget"][1]["item"], "Venue")
        self.assertEqual([c["task"] for c in plan["checklist"]], ["Buy cake", "Buy cake (2)"])
        self.assertEqual(plan["checklist"][0]["priority"], "medium")
        self.assertEqual(plan["assumptions"], ["A"])

    def test_precheck_finds_budget_overlap_and_capacity(self):
        event = {"budget": 1000, "guests": 10, "additional_details": {"venue_capacity": "5"}}
        plan = {
            "budget": [{"amount": 700}, {"amount": 500}],
            "schedule": [
                {"time": "10:00", "duration": "1 hour", "activity": "Setup"},
                {"time": "10:30", "duration": "30 min", "activity": "Doors"},
            ],
        }
        checks = trio.precheck(event, plan)
        self.assertEqual(checks["budget_total"], 1200)
        self.assertEqual(checks["over_budget_by"], 200)
        self.assertTrue(checks["schedule_overlaps"])
        self.assertIn("capacity_issue", checks)

    def test_apply_checks_overrides_a_positive_review(self):
        review = {"approved": True, "issues": [], "risk_level": "low", "recommendations": []}
        checks = {
            "budget_total": 1200,
            "budget_limit": 1000,
            "over_budget_by": 200,
            "unallocated": 0,
            "schedule_overlaps": [],
            "capacity_issue": None,
        }
        out = trio.apply_checks(review, checks)
        self.assertFalse(out["approved"])
        self.assertEqual(out["risk_level"], "medium")
        self.assertTrue(out["issues"][0].startswith("Automated check"))


class SanitizationTests(unittest.TestCase):
    def test_clean_text_strips_control_chars_and_dangerous_tags(self):
        raw = "<script>alert(1)</script>Hello\x00 \x07world"
        self.assertEqual(trio.clean_text(raw), "alert(1)Hello world")

    def test_clean_text_keeps_normal_text_and_caps_length(self):
        self.assertEqual(trio.clean_text("Venue < 50 people"), "Venue < 50 people")
        self.assertEqual(trio.clean_text("abcdef", 3), "abc")


class PipelineTests(unittest.TestCase):
    BRIEF = {
        "event_type": "Workshop",
        "event_date": "2026-01-01",
        "budget": 1000,
        "guests": 10,
        "additional_details": {"venue_capacity": 20},
    }

    def test_plan_pipeline_without_revision(self):
        with patch.object(trio, "ask_agent", side_effect=fake_agent):
            result, code = trio.do_plan(dict(self.BRIEF))
        self.assertEqual(code, 200)
        self.assertEqual(result["budget_total"], 900)
        self.assertFalse(result["revised"])
        self.assertTrue(result["review"]["approved"])
        self.assertEqual(result["mastermind"]["tasks"][0]["id"], "T1")

    def test_plan_pipeline_revises_after_a_failed_review(self):
        with patch.object(trio, "ask_agent", side_effect=fixed_agent):
            result, code = trio.do_plan(dict(self.BRIEF))
        self.assertEqual(code, 200)
        self.assertTrue(result["revised"])
        self.assertEqual(result["plan"]["event_summary"], "Fixed")
        self.assertTrue(result["review"]["approved"])

    def test_over_budget_plan_cannot_be_approved(self):
        def over_budget_agent(role, instruction, payload, temperature=0.4):
            if role in ("Workhorse", "Workhorse - revision"):
                return {
                    "event_summary": "Too much",
                    "schedule": [],
                    "budget": [{"item": "Room", "amount": 9999}],
                    "checklist": [],
                    "assumptions": [],
                }
            if role.startswith("Devil's Advocate"):
                return {"approved": True, "issues": [], "risk_level": "low", "recommendations": []}
            return fake_agent(role, instruction, payload, temperature)

        with patch.object(trio, "ask_agent", side_effect=over_budget_agent):
            result, code = trio.do_plan(dict(self.BRIEF))
        self.assertEqual(code, 200)
        self.assertFalse(result["review"]["approved"])
        self.assertTrue(any("Automated check" in i for i in result["review"]["issues"]))


class ShareApiTests(unittest.TestCase):
    def setUp(self):
        self.client = trio.app.test_client()

    def _create(self):
        r = self.client.post("/api/share", json={"data": PLAN_BLOB})
        self.assertEqual(r.status_code, 200)
        return r.get_json()

    def test_share_lifecycle(self):
        st = self._create()
        write, read = st["write_token"], st["read_token"]
        self.assertEqual(self.client.get(f"/api/share/{write}").status_code, 200)
        self.assertEqual(self.client.get(f"/api/share/{read}").status_code, 404)  # private until made public

        r = self.client.put(f"/api/share/{write}/public", json={"public": True})
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.get_json()["public"])
        self.assertEqual(self.client.get(f"/api/share/{read}").status_code, 200)

        r = self.client.put(f"/api/share/{write}/checks", json={"checks": {"Book room": 1}})
        self.assertEqual(r.status_code, 200)

        r = self.client.post(f"/api/share/{write}/rotate")
        self.assertEqual(r.status_code, 200)
        new_write = r.get_json()["write_token"]
        self.assertEqual(self.client.get(f"/api/share/{write}").status_code, 404)

        self.assertEqual(self.client.delete(f"/api/share/{new_write}").status_code, 200)
        self.assertEqual(self.client.get(f"/api/share/{new_write}").status_code, 404)

    def test_share_requires_a_plan(self):
        self.assertEqual(self.client.post("/api/share", json={"data": {"event": {}}}).status_code, 400)


class RequestValidationTests(unittest.TestCase):
    def test_valid_brief_is_normalised(self):
        event, err = trio._event_from_plan_request(
            {
                "event_type": "Workshop",
                "event_date": "2026-01-01",
                "budget": "5000",
                "guests": "20",
                "location": "",
            }
        )
        self.assertIsNone(err)
        self.assertEqual(event["budget"], 5000.0)
        self.assertEqual(event["guests"], 20)
        self.assertEqual(event["location"], "Not specified")

    def test_missing_fields_and_bad_numbers_are_rejected(self):
        _, err = trio._event_from_plan_request({"event_type": "Party"})
        self.assertEqual(err[1], 400)
        _, err = trio._event_from_plan_request(
            {
                "event_type": "Party",
                "event_date": "2026-01-01",
                "budget": 0,
                "guests": 10,
            }
        )
        self.assertEqual(err[1], 400)
        _, err = trio._event_from_plan_request(
            {
                "event_type": "Party",
                "event_date": "2026-01-01",
                "budget": "lots",
                "guests": 10,
            }
        )
        self.assertEqual(err[1], 400)


class RouteTests(unittest.TestCase):
    def setUp(self):
        self.client = trio.app.test_client()

    def test_pages_render(self):
        self.assertEqual(self.client.get("/").status_code, 200)
        self.assertEqual(self.client.get("/plan").status_code, 200)

    def test_debug_is_off_by_default(self):
        self.assertEqual(self.client.get("/debug").status_code, 404)
        self.assertEqual(self.client.get("/api/debug/traces").status_code, 404)

    def test_invalid_share_link_is_404(self):
        self.assertEqual(self.client.get("/share/does-not-exist").status_code, 404)
        self.assertEqual(self.client.get("/api/share/does-not-exist").status_code, 404)

    def test_api_plan_rejects_incomplete_brief(self):
        r = self.client.post("/api/plan", json={"event_type": "Party"})
        self.assertEqual(r.status_code, 400)

    def test_security_headers_are_present(self):
        headers = self.client.get("/").headers
        self.assertEqual(headers.get("Referrer-Policy"), "no-referrer")
        self.assertEqual(headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(headers.get("X-Frame-Options"), "DENY")
        self.assertIn("default-src 'self'", headers.get("Content-Security-Policy", ""))
        self.assertIn("frame-ancestors 'none'", headers.get("Content-Security-Policy", ""))
        self.assertIsNotNone(headers.get("Permissions-Policy"))


if __name__ == "__main__":
    unittest.main()

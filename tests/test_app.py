"""Basic, fast, offline tests. No real model calls and no network access."""
import json
import os
import tempfile
import unittest

os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="trio-tests-")
os.environ["ENABLE_DEBUG_ROUTE"] = "0"
os.environ["LLM_RATE_PER_HOUR"] = "1000"

import app as trio  # noqa: E402  (import after env is set)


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
        checks = {"budget_total": 1200, "budget_limit": 1000, "over_budget_by": 200,
                  "unallocated": 0, "schedule_overlaps": [], "capacity_issue": None}
        out = trio.apply_checks(review, checks)
        self.assertFalse(out["approved"])
        self.assertEqual(out["risk_level"], "medium")
        self.assertTrue(out["issues"][0].startswith("Automated check"))


class RequestValidationTests(unittest.TestCase):
    def test_valid_brief_is_normalised(self):
        event, err = trio._event_from_plan_request({
            "event_type": "Workshop", "event_date": "2026-01-01",
            "budget": "5000", "guests": "20", "location": "",
        })
        self.assertIsNone(err)
        self.assertEqual(event["budget"], 5000.0)
        self.assertEqual(event["guests"], 20)
        self.assertEqual(event["location"], "Not specified")

    def test_missing_fields_and_bad_numbers_are_rejected(self):
        _, err = trio._event_from_plan_request({"event_type": "Party"})
        self.assertEqual(err[1], 400)
        _, err = trio._event_from_plan_request({
            "event_type": "Party", "event_date": "2026-01-01", "budget": 0, "guests": 10,
        })
        self.assertEqual(err[1], 400)
        _, err = trio._event_from_plan_request({
            "event_type": "Party", "event_date": "2026-01-01", "budget": "lots", "guests": 10,
        })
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


if __name__ == "__main__":
    unittest.main()

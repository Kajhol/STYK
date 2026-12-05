"""Kontrola przed pitchem przechodzi na świeżym seedzie i wyłapuje błąd."""

from app import demo_check


def _adapter(client):
    def call(method, path, body, user):
        headers = {"X-Demo-User": user} if user else {}
        response = client.request(method, path, json=body, headers=headers)
        try:
            return response.status_code, response.json()
        except ValueError:
            return response.status_code, None

    return call


def test_all_stage_paths_pass_on_fresh_seed(demo):
    results = demo_check.run_checks(_adapter(demo))
    failed = [label for ok, label in results if not ok and "Frontend" not in label]  # dist w CI nie istnieje
    assert failed == []
    assert len(results) >= 18


def test_reports_a_broken_scenario(demo):
    def broken(method, path, body, user):
        status, data = _adapter(demo)(method, path, body, user)
        if path == "/api/plans/along_01/matches":
            data = {**data, "best": None}
        return status, data

    failed = [label for ok, label in demo_check.run_checks(broken) if not ok]
    assert any(label.startswith("Scenariusz A, limit 8 min") for label in failed)

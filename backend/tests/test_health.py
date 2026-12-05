def test_health_returns_ok(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_meta_exposes_demo_mode_and_app_clock(client, monkeypatch):
    from app import config

    monkeypatch.setattr(config, "NOW_OVERRIDE", "2026-12-06T08:00:00+01:00")
    response = client.get("/api/meta")
    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "STYK"
    assert body["now"] == "2026-12-06T07:00:00+00:00"
    assert body["timezone"] == "Europe/Warsaw"
    assert isinstance(body["demo_mode"], bool)
    assert isinstance(body["llm_enabled"], bool)


def test_unknown_api_route_is_json_404_not_frontend(client):
    response = client.get("/api/nie-istnieje")
    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/json")

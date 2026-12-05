"""Jeden serwer na demo: backend serwuje frontend/dist i obsługuje trasy Reacta."""

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import SpaStaticFiles


def _client(tmp_path) -> TestClient:
    (tmp_path / "index.html").write_text("<html>STYK</html>", encoding="utf-8")
    (tmp_path / "app.js").write_text("console.log('ok')", encoding="utf-8")
    app = FastAPI()
    app.mount("/", SpaStaticFiles(directory=tmp_path, html=True), name="frontend")
    return TestClient(app)


def test_client_side_route_falls_back_to_index(tmp_path):
    response = _client(tmp_path).get("/potencjal")
    assert response.status_code == 200
    assert "STYK" in response.text


def test_existing_asset_is_served(tmp_path):
    assert _client(tmp_path).get("/app.js").status_code == 200


def test_missing_asset_and_api_paths_stay_404(tmp_path):
    client = _client(tmp_path)
    assert client.get("/brak.js").status_code == 404
    assert client.get("/api/brak").status_code == 404

// Adres API: gdy frontend jest serwowany przez backend, wystarczy ten sam origin.
// Przy osobnym serwerze (port 5173) ustaw window.STYK_API_URL albo zostaw domyślny :8000.
const API_URL =
  window.STYK_API_URL ??
  (location.port === "5173" ? "http://localhost:8000" : "");

async function checkHealth() {
  const el = document.getElementById("api-status");
  try {
    const res = await fetch(`${API_URL}/health`);
    const data = await res.json();
    el.textContent = data.status === "ok" ? "działa" : "błąd";
  } catch {
    el.textContent = "brak połączenia z API";
  }
}

checkHealth();

-- Schemat bazy STYK (SQLite). Tabele dodaje task 2.4 na podstawie FUSION_Concept §6.
-- Zasady:
--   * zawsze CREATE TABLE IF NOT EXISTS (init_db jest wywoływane przy każdym starcie i w testach),
--   * czasy jako TEXT w ISO 8601 UTC (app/clock.py: to_iso / parse_iso),
--   * listy (tagi, tryby) jako TEXT z JSON-em,
--   * statusy jako TEXT z CHECK (...) zgodnym z §6.

CREATE TABLE IF NOT EXISTS app_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

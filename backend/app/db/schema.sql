-- Schemat bazy STYK (SQLite) na podstawie FUSION_Concept §6.
-- Zasady:
--   * zawsze CREATE TABLE IF NOT EXISTS (init_db jest wywoływane przy każdym starcie i w testach),
--   * czasy jako TEXT w ISO 8601 UTC (app/clock.py: to_iso / parse_iso),
--   * pieniądze w całkowitych groszach (*_grosz), minuty nieujemne,
--   * listy (tagi, tryby, warunki) jako TEXT z JSON-em,
--   * statusy jako TEXT z CHECK (...) zgodnym z §6.

CREATE TABLE IF NOT EXISTS app_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id                  TEXT PRIMARY KEY,
    display_name        TEXT NOT NULL,
    community_id        TEXT NOT NULL,
    verification_status TEXT NOT NULL DEFAULT 'DEMO' CHECK (verification_status IN ('DEMO', 'UNVERIFIED')),
    active              INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

-- Tylko publiczne punkty kampusu; x/y to schemat 0–100, nie GPS.
CREATE TABLE IF NOT EXISTS places (
    id           TEXT PRIMARY KEY,
    community_id TEXT NOT NULL,
    label        TEXT NOT NULL,
    public_zone  INTEGER NOT NULL DEFAULT 1 CHECK (public_zone IN (0, 1)),
    x            REAL,
    y            REAL
);

CREATE TABLE IF NOT EXISTS edges (
    from_place_id  TEXT NOT NULL REFERENCES places (id),
    to_place_id    TEXT NOT NULL REFERENCES places (id),
    travel_minutes INTEGER NOT NULL CHECK (travel_minutes >= 0),
    active         INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    PRIMARY KEY (from_place_id, to_place_id),
    CHECK (from_place_id <> to_place_id)
);

CREATE TABLE IF NOT EXISTS blocks (
    blocker_id TEXT NOT NULL REFERENCES users (id),
    blocked_id TEXT NOT NULL REFERENCES users (id),
    PRIMARY KEY (blocker_id, blocked_id)
);

-- Tag rezultatu (np. naprawa_odziezy) -> zdolność planu, która go umożliwia (np. maszyna_do_szycia), §3.2.
CREATE TABLE IF NOT EXISTS tag_requirements (
    result_tag     TEXT NOT NULL,
    capability_tag TEXT NOT NULL,
    PRIMARY KEY (result_tag, capability_tag)
);

-- Gotowe czynności na ekranie Start. Zdolności presetu to katalog, z którego plan bierze typ i opis.
CREATE TABLE IF NOT EXISTS presets (
    id           TEXT PRIMARY KEY,
    sort_order   INTEGER NOT NULL,
    label        TEXT NOT NULL,
    mode         TEXT NOT NULL CHECK (mode IN ('ALONG', 'TOGETHER')),
    title        TEXT NOT NULL,
    tags         TEXT NOT NULL,  -- JSON: ["odbior", ...]
    place_ids    TEXT NOT NULL,  -- JSON
    capabilities TEXT NOT NULL   -- JSON: [{tag, type, label, quantity, conditions}]
);

CREATE TABLE IF NOT EXISTS plans (
    id                       TEXT PRIMARY KEY,
    host_id                  TEXT NOT NULL REFERENCES users (id),
    community_id             TEXT NOT NULL,
    mode                     TEXT NOT NULL CHECK (mode IN ('ALONG', 'TOGETHER')),
    action_tag               TEXT NOT NULL,
    title                    TEXT NOT NULL,
    created_at               TEXT NOT NULL,
    start_at                 TEXT NOT NULL,
    base_end_at              TEXT NOT NULL,
    accept_until             TEXT NOT NULL,
    extra_budget_minutes     INTEGER NOT NULL CHECK (extra_budget_minutes >= 0),
    max_requests             INTEGER NOT NULL CHECK (max_requests >= 0),
    max_cost_grosz           INTEGER NOT NULL DEFAULT 0 CHECK (max_cost_grosz >= 0),
    allowed_detour_place_ids TEXT NOT NULL DEFAULT '[]',  -- JSON
    conditions               TEXT NOT NULL DEFAULT '[]',  -- JSON
    status                   TEXT NOT NULL DEFAULT 'OPEN'
                             CHECK (status IN ('OPEN', 'CLOSED_TO_JOIN', 'COMPLETED', 'CANCELLED')),
    version                  INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1)
);

CREATE TABLE IF NOT EXISTS plan_stops (
    plan_id              TEXT NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
    place_id             TEXT NOT NULL REFERENCES places (id),
    order_index          INTEGER NOT NULL CHECK (order_index >= 0),
    base_service_minutes INTEGER NOT NULL DEFAULT 0 CHECK (base_service_minutes >= 0),
    PRIMARY KEY (plan_id, order_index)
);

CREATE TABLE IF NOT EXISTS capabilities (
    plan_id    TEXT NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
    tag        TEXT NOT NULL,
    type       TEXT NOT NULL CHECK (type IN ('TASK', 'ITEM', 'SKILL')),
    label      TEXT NOT NULL DEFAULT '',
    quantity   INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 0),
    conditions TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (plan_id, tag)
);

CREATE TABLE IF NOT EXISTS needs (
    id                   TEXT PRIMARY KEY,
    requester_id         TEXT NOT NULL REFERENCES users (id),
    community_id         TEXT NOT NULL,
    title                TEXT NOT NULL,
    required_tags        TEXT NOT NULL,  -- JSON
    allowed_modes        TEXT NOT NULL,  -- JSON: ["ALONG"] / ["TOGETHER"] / oba
    service_place_id     TEXT NOT NULL REFERENCES places (id),
    handover_place_id    TEXT REFERENCES places (id),
    earliest_at          TEXT NOT NULL,
    deadline_at          TEXT NOT NULL,
    service_minutes      INTEGER NOT NULL CHECK (service_minutes >= 0),
    quantity             INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
    estimated_cost_grosz INTEGER NOT NULL DEFAULT 0 CHECK (estimated_cost_grosz >= 0),
    max_cost_grosz       INTEGER NOT NULL DEFAULT 0 CHECK (max_cost_grosz >= 0),
    status               TEXT NOT NULL DEFAULT 'OPEN'
                         CHECK (status IN ('OPEN', 'RESERVED', 'COMPLETED', 'CANCELLED', 'EXPIRED')),
    version              INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at           TEXT NOT NULL
);

-- Fuzje, przypisania, rezerwacje i zgody wypełnia 2.5 (akceptacja) i 2.7 (Role Switch).
CREATE TABLE IF NOT EXISTS fusions (
    id                TEXT PRIMARY KEY,
    plan_id           TEXT NOT NULL REFERENCES plans (id),
    plan_version      INTEGER NOT NULL,
    delta_minutes     INTEGER NOT NULL CHECK (delta_minutes >= 0),
    proposed_schedule TEXT NOT NULL,  -- JSON: kroki propozycji
    status            TEXT NOT NULL,  -- agregat przypisań, nie źródło prawdy o rezerwacji
    created_at        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
    id                     TEXT PRIMARY KEY,
    fusion_id              TEXT NOT NULL REFERENCES fusions (id),
    plan_id                TEXT NOT NULL REFERENCES plans (id),
    need_id                TEXT NOT NULL REFERENCES needs (id),
    need_version           INTEGER NOT NULL,
    status                 TEXT NOT NULL DEFAULT 'PROPOSED'
                           CHECK (status IN ('PROPOSED', 'PARTIALLY_ACCEPTED', 'CONFIRMED', 'COMPLETED',
                                             'DECLINED', 'CANCELLED', 'EXPIRED')),
    host_decision          TEXT NOT NULL DEFAULT 'PENDING'
                           CHECK (host_decision IN ('PENDING', 'ACCEPTED', 'DECLINED')),
    requester_decision     TEXT NOT NULL DEFAULT 'PENDING'
                           CHECK (requester_decision IN ('PENDING', 'ACCEPTED', 'DECLINED')),
    proposed_start_at      TEXT NOT NULL,
    proposed_end_at        TEXT NOT NULL,
    extra_minutes          INTEGER NOT NULL CHECK (extra_minutes >= 0),
    estimated_cost_grosz   INTEGER NOT NULL DEFAULT 0 CHECK (estimated_cost_grosz >= 0),
    host_confirmed_at      TEXT,
    requester_confirmed_at TEXT,
    version                INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1)
);

CREATE TABLE IF NOT EXISTS reservations (
    id            TEXT PRIMARY KEY,
    plan_id       TEXT NOT NULL REFERENCES plans (id),
    need_id       TEXT NOT NULL REFERENCES needs (id),
    assignment_id TEXT NOT NULL REFERENCES assignments (id),
    start_at      TEXT NOT NULL,
    end_at        TEXT NOT NULL,
    extra_minutes INTEGER NOT NULL CHECK (extra_minutes >= 0),
    cost_grosz    INTEGER NOT NULL DEFAULT 0 CHECK (cost_grosz >= 0),
    status        TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'RELEASED'))
);

-- Ta sama potrzeba nie może mieć dwóch aktywnych rezerwacji (§6, T09): pilnuje tego baza, nie tylko kod.
CREATE UNIQUE INDEX IF NOT EXISTS one_active_reservation_per_need
    ON reservations (need_id) WHERE status = 'ACTIVE';

CREATE TABLE IF NOT EXISTS follow_up_consents (
    user_id                 TEXT NOT NULL REFERENCES users (id),
    other_user_id           TEXT NOT NULL REFERENCES users (id),
    completed_assignment_id TEXT NOT NULL REFERENCES assignments (id),
    opt_in                  INTEGER NOT NULL CHECK (opt_in IN (0, 1)),
    updated_at              TEXT NOT NULL,
    PRIMARY KEY (user_id, completed_assignment_id)
);

CREATE INDEX IF NOT EXISTS needs_by_community ON needs (community_id, status);
CREATE INDEX IF NOT EXISTS plans_by_community ON plans (community_id, status);

-- Logowanie kontem uczelnianym (Microsoft Entra ID). Tabela users zostaje bez zmian:
-- dowód afiliacji trzymamy tutaj, żeby konta demo i stare bazy działały bez migracji.
-- Zapisujemy tylko identyfikator konta, e-mail i afiliację. Bez haseł i tokenów Microsoft.
CREATE TABLE IF NOT EXISTS auth_identities (
    provider     TEXT NOT NULL CHECK (provider IN ('microsoft')),
    subject      TEXT NOT NULL,
    user_id      TEXT NOT NULL UNIQUE REFERENCES users (id),
    email        TEXT NOT NULL,
    affiliation  TEXT NOT NULL CHECK (affiliation IN ('student', 'staff')),
    verified_at  TEXT NOT NULL,
    PRIMARY KEY (provider, subject)
);

-- Sesja w ciasteczku HttpOnly. W bazie tylko skrót SHA-256 tokenu, nigdy sam token.
CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users (id),
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

-- Projekty (P1, §3.4): szukanie ludzi do projektów technicznych. Poza silnikiem: bez delty, tras i TTL.
-- Status FULL nie jest zapisywany: wynika z liczby przyjętych zgłoszeń (members >= spots), więc nie może się rozjechać.
CREATE TABLE IF NOT EXISTS projects (
    id            TEXT PRIMARY KEY,
    owner_id      TEXT NOT NULL REFERENCES users (id),
    community_id  TEXT NOT NULL,
    category      TEXT NOT NULL CHECK (category IN ('cad', 'programowanie', 'elektronika')),
    title         TEXT NOT NULL,
    description   TEXT NOT NULL,
    looking_for   TEXT NOT NULL,  -- JSON: lista umiejętności, których autor szuka
    spots         INTEGER NOT NULL CHECK (spots BETWEEN 1 AND 10),
    weekly_hours  INTEGER NOT NULL CHECK (weekly_hours BETWEEN 1 AND 40),  -- szacunek autora, nie pomiar
    place_id      TEXT NOT NULL REFERENCES places (id),
    status        TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
    created_at    TEXT NOT NULL
);

-- Zgłoszenie widzi tylko autor projektu i osoba zgłaszająca. Odmowa bez konsekwencji.
CREATE TABLE IF NOT EXISTS project_requests (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects (id),
    user_id     TEXT NOT NULL REFERENCES users (id),
    message     TEXT NOT NULL DEFAULT '',
    skills      TEXT NOT NULL,  -- JSON: podzbiór looking_for projektu
    status      TEXT NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN')),
    created_at  TEXT NOT NULL,
    decided_at  TEXT
);

-- Ponowne kliknięcie „Zgłaszam się” nie tworzy duplikatu: jedna aktywna prośba na osobę i projekt.
CREATE UNIQUE INDEX IF NOT EXISTS one_active_request_per_person
    ON project_requests (project_id, user_id) WHERE status IN ('PENDING', 'ACCEPTED');
CREATE INDEX IF NOT EXISTS projects_by_community ON projects (community_id, created_at);

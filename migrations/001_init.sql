-- The eight entities the prototype needs, with the field names of
-- TECH_SPEC §13. One user, one SQLite file. Times are RFC 3339 UTC text.

CREATE TABLE user (
  id          TEXT PRIMARY KEY,
  msisdn      TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  language    TEXT NOT NULL,
  voice       TEXT NOT NULL,
  mode        TEXT NOT NULL DEFAULT 'backup',
  senior_flag INTEGER NOT NULL DEFAULT 0,
  -- The CallSaathi number that answers for this user.
  did         TEXT NOT NULL
);

CREATE TABLE contact (
  id       TEXT PRIMARY KEY,
  user_id  TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  name     TEXT NOT NULL,
  relation TEXT,
  -- JSON array of group keys: family, friends, work, clients, services.
  groups   TEXT NOT NULL DEFAULT '[]',
  priority INTEGER NOT NULL DEFAULT 0
);

-- A contact's numbers, one row each, so every saved number matches (PRI-5).
CREATE TABLE contact_number (
  contact_id TEXT NOT NULL REFERENCES contact(id) ON DELETE CASCADE,
  msisdn     TEXT NOT NULL,
  PRIMARY KEY (contact_id, msisdn)
);
CREATE INDEX contact_number_msisdn ON contact_number(msisdn);

CREATE TABLE rule (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  -- JSON, shaped by type. See internal/policy.
  payload    TEXT NOT NULL,
  -- The rule in the user's own words, shown on its card.
  sentence   TEXT NOT NULL,
  source     TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT,
  active     INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE block (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  msisdn_hash TEXT NOT NULL,
  -- Kept so the user can see and unblock it; shown masked.
  msisdn      TEXT NOT NULL,
  reason      TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  expires_at  TEXT,
  UNIQUE (user_id, msisdn_hash)
);

CREATE TABLE call (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  direction          TEXT NOT NULL DEFAULT 'inbound',
  caller_msisdn_hash TEXT,
  -- Null when the network withheld it.
  caller_msisdn      TEXT,
  contact_id         TEXT REFERENCES contact(id) ON DELETE SET NULL,
  started_at         TEXT NOT NULL,
  duration           INTEGER NOT NULL DEFAULT 0,
  mode               TEXT NOT NULL,
  language           TEXT,
  category           TEXT,
  outcome            TEXT,
  deciding_rule      TEXT,
  scam_tier          TEXT,
  degraded           INTEGER NOT NULL DEFAULT 0,
  -- Path under RECORDINGS_DIR, or null when no audio was kept.
  recording          TEXT,
  gist               TEXT
);
CREATE INDEX call_user_started ON call(user_id, started_at DESC);

CREATE TABLE call_turn (
  call_id        TEXT NOT NULL REFERENCES call(id) ON DELETE CASCADE,
  idx            INTEGER NOT NULL,
  speaker        TEXT NOT NULL,
  text           TEXT NOT NULL,
  started_at     TEXT NOT NULL,
  asr_confidence REAL,
  PRIMARY KEY (call_id, idx)
);

CREATE TABLE scam_verdict (
  call_id       TEXT NOT NULL REFERENCES call(id) ON DELETE CASCADE,
  turn_index    INTEGER NOT NULL,
  tier          TEXT NOT NULL,
  -- JSON array of signal-group keys.
  signals       TEXT NOT NULL DEFAULT '[]',
  model_version TEXT NOT NULL,
  PRIMARY KEY (call_id, turn_index)
);

CREATE TABLE message (
  call_id         TEXT PRIMARY KEY REFERENCES call(id) ON DELETE CASCADE,
  caller          TEXT,
  body            TEXT NOT NULL,
  deadline        TEXT,
  callback_number TEXT
);

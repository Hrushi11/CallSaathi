-- What the user has told the agent that is not a rule (CTX-1), and
-- reminders suggested from what was said on a call (TSK-1).

CREATE TABLE fact (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  -- hours, routines, interests or expected.
  section    TEXT NOT NULL,
  text       TEXT NOT NULL,
  source     TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE reminder (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  call_id    TEXT REFERENCES call(id) ON DELETE SET NULL,
  -- Whose call it came from.
  from_name  TEXT,
  text       TEXT NOT NULL,
  due_at     TEXT NOT NULL,
  -- suggested: waiting for a yes or no. Nothing is saved by silence (TSK-2).
  -- Then saved, done or dismissed.
  state      TEXT NOT NULL DEFAULT 'suggested',
  created_at TEXT NOT NULL
);

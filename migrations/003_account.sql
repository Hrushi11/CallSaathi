-- Do Not Disturb, the app's own settings, whether setup is finished, and
-- what a put-through needs to hand a call from the agent to the handset.

-- Do Not Disturb is on until this time. Every session has an end (DND-8).
ALTER TABLE user ADD COLUMN quiet_until TEXT;
-- The settings the app has changed, as one JSON object. Keys it has not
-- changed are absent and the app shows its defaults.
ALTER TABLE user ADD COLUMN settings TEXT NOT NULL DEFAULT '{}';
ALTER TABLE user ADD COLUMN setup_done INTEGER NOT NULL DEFAULT 0;
-- A database that exists before this migration was set up by hand.
UPDATE user SET setup_done = 1;

-- Put-through: 'ringing' while the handset is being rung, then
-- 'answered' or 'missed'. Null for a call that was never connected.
ALTER TABLE call ADD COLUMN connect_state TEXT;
ALTER TABLE call ADD COLUMN connect_at TEXT;

-- What a flagged caller claimed and asked for, shown to the user so they
-- can judge the call themselves (SCM-4).
ALTER TABLE call ADD COLUMN scam_claimed TEXT;
ALTER TABLE call ADD COLUMN scam_asked_for TEXT;

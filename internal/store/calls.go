package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"github.com/neeveshjain/CallSaathi/internal/id"
	"github.com/neeveshjain/CallSaathi/internal/policy"
)

// Call is one handled call.
type Call struct {
	ID string
	// CallerNumber is empty when the network withheld it.
	CallerNumber string
	ContactID    string
	// ContactName is filled in when the number belongs to a saved person.
	ContactName  string
	StartedAt    time.Time
	Duration     time.Duration
	Mode         policy.Mode
	Language     string
	Category     policy.Category
	Outcome      policy.Outcome
	DecidingRule string
	ScamTier     policy.ScamTier
	Degraded     bool
	// Recording is a path under the recordings folder, empty if none kept.
	Recording string
	Gist      string
	// ScamClaimed and ScamAskedFor are set when the call was flagged.
	ScamClaimed  string
	ScamAskedFor string
	// ConnectState is "ringing", "answered" or "missed" for a call the
	// agent put through, and empty otherwise.
	ConnectState string
	ConnectAt    time.Time
}

// Turn is one thing said in a call.
type Turn struct {
	Index      int
	Speaker    string // "agent" or "caller"
	Text       string
	StartedAt  time.Time
	Confidence float64
}

// Verdict is the guard's judgement after one caller turn.
type Verdict struct {
	TurnIndex    int
	Tier         policy.ScamTier
	Signals      []string
	ModelVersion string
}

// Message is what a caller left for the user.
type Message struct {
	Caller         string
	Body           string
	Deadline       *time.Time
	CallbackNumber string
}

// CallDetail is a call with everything said in it.
type CallDetail struct {
	Call
	Turns    []Turn
	Verdicts []Verdict
	Message  *Message
}

// StartCall records that the agent has answered a call.
func (s *Store) StartCall(ctx context.Context, callerNumber, contactID string, mode policy.Mode, at time.Time) (string, error) {
	user, err := s.User(ctx)
	if err != nil {
		return "", err
	}
	callID := id.New()
	var hash any
	if callerNumber != "" {
		hash = s.Hash(callerNumber)
	}
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO call (id, user_id, caller_msisdn_hash, caller_msisdn, contact_id, started_at, mode)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		callID, user.ID, hash, nullable(callerNumber), nullable(contactID), stamp(at), string(mode))
	return callID, err
}

// AddTurn appends one utterance to a call's transcript.
func (s *Store) AddTurn(ctx context.Context, callID string, t Turn) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO call_turn (call_id, idx, speaker, text, started_at, asr_confidence) VALUES (?, ?, ?, ?, ?, ?)`,
		callID, t.Index, t.Speaker, t.Text, stamp(t.StartedAt), t.Confidence)
	return err
}

// AppendTurn adds an utterance at the end of a call's transcript.
func (s *Store) AppendTurn(ctx context.Context, callID, speaker, text string, at time.Time) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO call_turn (call_id, idx, speaker, text, started_at)
		 SELECT ?, COALESCE(MAX(idx) + 1, 0), ?, ?, ? FROM call_turn WHERE call_id = ?`,
		callID, speaker, text, stamp(at), callID)
	return err
}

// AddVerdict records the guard's verdict for one caller turn (SCM-1).
func (s *Store) AddVerdict(ctx context.Context, callID string, v Verdict) error {
	signals, err := json.Marshal(v.Signals)
	if err != nil {
		return err
	}
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO scam_verdict (call_id, turn_index, tier, signals, model_version) VALUES (?, ?, ?, ?, ?)
		 ON CONFLICT (call_id, turn_index) DO UPDATE SET
		   tier = excluded.tier, signals = excluded.signals, model_version = excluded.model_version`,
		callID, v.TurnIndex, string(v.Tier), string(signals), v.ModelVersion)
	return err
}

// CallEnd is what is known once a call is over.
type CallEnd struct {
	Duration     time.Duration
	Language     string
	Category     policy.Category
	Outcome      policy.Outcome
	DecidingRule string
	ScamTier     policy.ScamTier
	Degraded     bool
	Recording    string
	Gist         string
	ScamClaimed  string
	ScamAskedFor string
}

// FinishCall records how a call ended. Every call gets exactly one
// outcome and the rule that decided it (SCR-5).
func (s *Store) FinishCall(ctx context.Context, callID string, end CallEnd) error {
	return affected(s.db.ExecContext(ctx,
		`UPDATE call SET duration = ?, language = ?, category = ?, outcome = ?, deciding_rule = ?,
		        scam_tier = ?, degraded = ?, recording = COALESCE(?, recording), gist = ?,
		        scam_claimed = ?, scam_asked_for = ? WHERE id = ?`,
		int(end.Duration.Seconds()), nullable(end.Language), nullable(string(end.Category)),
		string(end.Outcome), end.DecidingRule, nullable(string(end.ScamTier)), end.Degraded,
		nullable(end.Recording), nullable(end.Gist),
		nullable(end.ScamClaimed), nullable(end.ScamAskedFor), callID))
}

// SaveMessage stores what the caller left.
func (s *Store) SaveMessage(ctx context.Context, callID string, m Message) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO message (call_id, caller, body, deadline, callback_number) VALUES (?, ?, ?, ?, ?)
		 ON CONFLICT (call_id) DO UPDATE SET caller = excluded.caller, body = excluded.body,
		   deadline = excluded.deadline, callback_number = excluded.callback_number`,
		callID, nullable(m.Caller), m.Body, stampPtr(m.Deadline), nullable(m.CallbackNumber))
	return err
}

const callColumns = `c.id, COALESCE(c.caller_msisdn, ''), COALESCE(c.contact_id, ''), COALESCE(p.name, ''),
	c.started_at, c.duration, c.mode, COALESCE(c.language, ''), COALESCE(c.category, ''),
	COALESCE(c.outcome, ''), COALESCE(c.deciding_rule, ''), COALESCE(c.scam_tier, ''),
	c.degraded, COALESCE(c.recording, ''), COALESCE(c.gist, ''),
	COALESCE(c.scam_claimed, ''), COALESCE(c.scam_asked_for, ''),
	COALESCE(c.connect_state, ''), COALESCE(c.connect_at, '')`

type scanner interface{ Scan(dest ...any) error }

func scanCall(row scanner) (Call, error) {
	var c Call
	var started, mode, category, outcome, tier, connectAt string
	var seconds int
	err := row.Scan(&c.ID, &c.CallerNumber, &c.ContactID, &c.ContactName, &started, &seconds, &mode,
		&c.Language, &category, &outcome, &c.DecidingRule, &tier, &c.Degraded, &c.Recording, &c.Gist,
		&c.ScamClaimed, &c.ScamAskedFor, &c.ConnectState, &connectAt)
	c.StartedAt, c.ConnectAt = parse(started), parse(connectAt)
	c.Duration = time.Duration(seconds) * time.Second
	c.Mode, c.Category, c.Outcome, c.ScamTier = policy.Mode(mode), policy.Category(category), policy.Outcome(outcome), policy.ScamTier(tier)
	return c, err
}

// Calls lists finished calls, newest first.
func (s *Store) Calls(ctx context.Context, limit int) ([]Call, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT `+callColumns+` FROM call c LEFT JOIN contact p ON p.id = c.contact_id
		  WHERE c.outcome IS NOT NULL ORDER BY c.started_at DESC, c.id DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var out []Call
	for rows.Next() {
		c, err := scanCall(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// Call returns one call with its transcript, verdicts and message.
func (s *Store) Call(ctx context.Context, callID string) (CallDetail, error) {
	var d CallDetail
	c, err := scanCall(s.db.QueryRowContext(ctx,
		`SELECT `+callColumns+` FROM call c LEFT JOIN contact p ON p.id = c.contact_id WHERE c.id = ?`, callID))
	if err != nil {
		return d, found(err)
	}
	d.Call = c

	turns, err := s.db.QueryContext(ctx,
		`SELECT idx, speaker, text, started_at, COALESCE(asr_confidence, 0) FROM call_turn WHERE call_id = ? ORDER BY idx`, callID)
	if err != nil {
		return d, err
	}
	defer func() { _ = turns.Close() }()
	for turns.Next() {
		var t Turn
		var started string
		if err := turns.Scan(&t.Index, &t.Speaker, &t.Text, &started, &t.Confidence); err != nil {
			return d, err
		}
		t.StartedAt = parse(started)
		d.Turns = append(d.Turns, t)
	}
	if err := turns.Err(); err != nil {
		return d, err
	}

	verdicts, err := s.db.QueryContext(ctx,
		`SELECT turn_index, tier, signals, model_version FROM scam_verdict WHERE call_id = ? ORDER BY turn_index`, callID)
	if err != nil {
		return d, err
	}
	defer func() { _ = verdicts.Close() }()
	for verdicts.Next() {
		var v Verdict
		var tier, signals string
		if err := verdicts.Scan(&v.TurnIndex, &tier, &signals, &v.ModelVersion); err != nil {
			return d, err
		}
		v.Tier = policy.ScamTier(tier)
		_ = json.Unmarshal([]byte(signals), &v.Signals)
		d.Verdicts = append(d.Verdicts, v)
	}
	if err := verdicts.Err(); err != nil {
		return d, err
	}

	var m Message
	var caller, callback, deadline sql.NullString
	err = s.db.QueryRowContext(ctx,
		`SELECT caller, body, deadline, callback_number FROM message WHERE call_id = ?`, callID).
		Scan(&caller, &m.Body, &deadline, &callback)
	switch err = found(err); {
	case err == nil:
		m.Caller, m.CallbackNumber, m.Deadline = caller.String, callback.String, parsePtr(deadline)
		d.Message = &m
	case errors.Is(err, ErrNotFound):
	default:
		return d, err
	}
	return d, nil
}

// LatestCallStart returns when the most recent call began, including one
// still in progress. The second result is false when there are no calls.
func (s *Store) LatestCallStart(ctx context.Context) (time.Time, bool, error) {
	var started sql.NullString
	if err := s.db.QueryRowContext(ctx, `SELECT MAX(started_at) FROM call`).Scan(&started); err != nil {
		return time.Time{}, false, err
	}
	if !started.Valid {
		return time.Time{}, false, nil
	}
	return parse(started.String), true, nil
}

// DeleteCall removes a call and, through the schema, its transcript,
// verdicts and message.
func (s *Store) DeleteCall(ctx context.Context, callID string) error {
	return affected(s.db.ExecContext(ctx, `DELETE FROM call WHERE id = ?`, callID))
}

// SetRecording records the file holding a call's audio, or clears it with "".
func (s *Store) SetRecording(ctx context.Context, callID, file string) error {
	return affected(s.db.ExecContext(ctx, `UPDATE call SET recording = ? WHERE id = ?`, nullable(file), callID))
}

// Recordings lists every recording file kept, for deleting them all.
func (s *Store) Recordings(ctx context.Context) ([]string, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT recording FROM call WHERE recording IS NOT NULL`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var out []string
	for rows.Next() {
		var f string
		if err := rows.Scan(&f); err != nil {
			return nil, err
		}
		out = append(out, f)
	}
	return out, rows.Err()
}

// ClearRecordings forgets every recording file.
func (s *Store) ClearRecordings(ctx context.Context) error {
	_, err := s.db.ExecContext(ctx, `UPDATE call SET recording = NULL`)
	return err
}

// SetConnect records where a put-through stands: "ringing", "answered" or
// "missed".
func (s *Store) SetConnect(ctx context.Context, callID, state string, at time.Time) error {
	return affected(s.db.ExecContext(ctx,
		`UPDATE call SET connect_state = ?, connect_at = ? WHERE id = ?`, state, stamp(at), callID))
}

// RingingCall returns the newest call being put through since the given
// time. When number is not empty only a call from that number matches.
func (s *Store) RingingCall(ctx context.Context, number string, since time.Time) (Call, error) {
	query := `SELECT ` + callColumns + ` FROM call c LEFT JOIN contact p ON p.id = c.contact_id
		  WHERE c.connect_state = 'ringing' AND c.connect_at >= ?`
	args := []any{stamp(since)}
	if number != "" {
		query += ` AND c.caller_msisdn_hash = ?`
		args = append(args, s.Hash(number))
	}
	c, err := scanCall(s.db.QueryRowContext(ctx, query+` ORDER BY c.connect_at DESC LIMIT 1`, args...))
	return c, found(err)
}

// ConnectedSince reports whether a put-through was attempted for this
// number since the given time, in any call other than `exceptCall`.
func (s *Store) ConnectedSince(ctx context.Context, number, exceptCall string, since time.Time) (bool, error) {
	if number == "" {
		return false, nil
	}
	var n int
	err := s.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM call WHERE caller_msisdn_hash = ? AND id <> ?
		    AND connect_state IS NOT NULL AND connect_at >= ?`,
		s.Hash(number), exceptCall, stamp(since)).Scan(&n)
	return n > 0, err
}

// RecordingsBefore lists the calls begun before a time that still have a
// recording.
func (s *Store) RecordingsBefore(ctx context.Context, before time.Time) ([]string, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id FROM call WHERE recording IS NOT NULL AND started_at < ?`, stamp(before))
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var out []string
	for rows.Next() {
		var callID string
		if err := rows.Scan(&callID); err != nil {
			return nil, err
		}
		out = append(out, callID)
	}
	return out, rows.Err()
}

// DeleteTranscriptsBefore removes what was said, and any message left, in
// calls begun before a time. The call log entry and its summary stay.
func (s *Store) DeleteTranscriptsBefore(ctx context.Context, before time.Time) error {
	old := `(SELECT id FROM call WHERE started_at < ?)`
	if _, err := s.db.ExecContext(ctx, `DELETE FROM call_turn WHERE call_id IN `+old, stamp(before)); err != nil {
		return err
	}
	_, err := s.db.ExecContext(ctx, `DELETE FROM message WHERE call_id IN `+old, stamp(before))
	return err
}

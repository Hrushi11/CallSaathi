package store

import (
	"context"
	"database/sql"
	"time"

	"github.com/neeveshjain/CallSaathi/internal/id"
)

// Fact is something the user told the agent that is not a rule.
type Fact struct {
	ID        string
	Section   string
	Text      string
	Source    string
	CreatedAt time.Time
}

// AddFact stores a fact.
func (s *Store) AddFact(ctx context.Context, f Fact) (Fact, error) {
	user, err := s.User(ctx)
	if err != nil {
		return f, err
	}
	f.ID = id.New()
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO fact (id, user_id, section, text, source, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
		f.ID, user.ID, f.Section, f.Text, f.Source, stamp(f.CreatedAt))
	return f, err
}

// Facts lists what the agent knows, newest first.
func (s *Store) Facts(ctx context.Context) ([]Fact, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, section, text, source, created_at FROM fact ORDER BY created_at DESC, id DESC`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var out []Fact
	for rows.Next() {
		var f Fact
		var created string
		if err := rows.Scan(&f.ID, &f.Section, &f.Text, &f.Source, &created); err != nil {
			return nil, err
		}
		f.CreatedAt = parse(created)
		out = append(out, f)
	}
	return out, rows.Err()
}

// DeleteFact removes a fact.
func (s *Store) DeleteFact(ctx context.Context, factID string) error {
	return affected(s.db.ExecContext(ctx, `DELETE FROM fact WHERE id = ?`, factID))
}

// Reminder is a commitment to act on, suggested from a call.
type Reminder struct {
	ID     string
	CallID string
	From   string
	Text   string
	DueAt  time.Time
	// State is suggested, saved, done or dismissed.
	State     string
	CreatedAt time.Time
}

// AddReminder stores a reminder in the given state.
func (s *Store) AddReminder(ctx context.Context, r Reminder) (Reminder, error) {
	user, err := s.User(ctx)
	if err != nil {
		return r, err
	}
	r.ID = id.New()
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO reminder (id, user_id, call_id, from_name, text, due_at, state, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		r.ID, user.ID, nullable(r.CallID), nullable(r.From), r.Text, stamp(r.DueAt), r.State, stamp(r.CreatedAt))
	return r, err
}

// Reminders lists reminders in one state, soonest first.
func (s *Store) Reminders(ctx context.Context, state string) ([]Reminder, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, COALESCE(call_id, ''), COALESCE(from_name, ''), text, due_at, state, created_at
		   FROM reminder WHERE state = ? ORDER BY due_at, id`, state)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var out []Reminder
	for rows.Next() {
		var r Reminder
		var due, created string
		if err := rows.Scan(&r.ID, &r.CallID, &r.From, &r.Text, &due, &r.State, &created); err != nil {
			return nil, err
		}
		r.DueAt, r.CreatedAt = parse(due), parse(created)
		out = append(out, r)
	}
	return out, rows.Err()
}

// SetReminder changes a reminder's state and, when due is not nil, its time.
func (s *Store) SetReminder(ctx context.Context, reminderID, state string, due *time.Time) error {
	if due != nil {
		return affected(s.db.ExecContext(ctx,
			`UPDATE reminder SET state = ?, due_at = ? WHERE id = ?`, state, stamp(*due), reminderID))
	}
	return affected(s.db.ExecContext(ctx, `UPDATE reminder SET state = ? WHERE id = ?`, state, reminderID))
}

// ReminderDue returns one reminder's due time.
func (s *Store) ReminderDue(ctx context.Context, reminderID string) (time.Time, error) {
	var due sql.NullString
	err := s.db.QueryRowContext(ctx, `SELECT due_at FROM reminder WHERE id = ?`, reminderID).Scan(&due)
	if err != nil {
		return time.Time{}, found(err)
	}
	return parse(due.String), nil
}

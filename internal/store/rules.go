package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"time"

	"github.com/neeveshjain/CallSaathi/internal/id"
	"github.com/neeveshjain/CallSaathi/internal/policy"
)

// RulePayload is the JSON stored with a rule. Which fields are set
// depends on the rule's type; see policy.Rule.
type RulePayload struct {
	Categories []policy.Category `json:"categories,omitempty"`
	NumberHash string            `json:"number_hash,omitempty"`
	ContactID  string            `json:"contact_id,omitempty"`
	Group      string            `json:"group,omitempty"`
	Do         policy.Action     `json:"do,omitempty"`
	Text       string            `json:"text,omitempty"`
}

// Rule is a rule as stored, with the sentence shown on its card.
type Rule struct {
	ID       string
	Type     policy.RuleType
	Payload  RulePayload
	Sentence string
	// Source says where it came from: said, calendar, noticed, call, correction.
	Source    string
	CreatedAt time.Time
	ExpiresAt *time.Time
	Active    bool
}

// ToPolicy converts a stored rule to the form the rules engine evaluates.
func (r Rule) ToPolicy() policy.Rule {
	return policy.Rule{
		ID:         r.ID,
		Type:       r.Type,
		Active:     r.Active,
		CreatedAt:  r.CreatedAt,
		ExpiresAt:  r.ExpiresAt,
		Categories: r.Payload.Categories,
		NumberHash: r.Payload.NumberHash,
		ContactID:  r.Payload.ContactID,
		Group:      r.Payload.Group,
		Do:         r.Payload.Do,
		Text:       r.Payload.Text,
	}
}

// Rules lists every rule, newest first.
func (s *Store) Rules(ctx context.Context) ([]Rule, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, type, payload, sentence, source, created_at, expires_at, active
		   FROM rule ORDER BY created_at DESC, id DESC`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var out []Rule
	for rows.Next() {
		var r Rule
		var typ, payload, created string
		var expires sql.NullString
		if err := rows.Scan(&r.ID, &typ, &payload, &r.Sentence, &r.Source, &created, &expires, &r.Active); err != nil {
			return nil, err
		}
		r.Type = policy.RuleType(typ)
		r.CreatedAt = parse(created)
		r.ExpiresAt = parsePtr(expires)
		if err := json.Unmarshal([]byte(payload), &r.Payload); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// PolicyRules returns every rule in the form the rules engine evaluates.
func (s *Store) PolicyRules(ctx context.Context) ([]policy.Rule, error) {
	rules, err := s.Rules(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]policy.Rule, 0, len(rules))
	for _, r := range rules {
		out = append(out, r.ToPolicy())
	}
	return out, nil
}

// CreateRule stores a new active rule and returns it with its id.
func (s *Store) CreateRule(ctx context.Context, r Rule) (Rule, error) {
	user, err := s.User(ctx)
	if err != nil {
		return r, err
	}
	payload, err := json.Marshal(r.Payload)
	if err != nil {
		return r, err
	}
	r.ID = id.New()
	r.Active = true
	if r.CreatedAt.IsZero() {
		r.CreatedAt = time.Now()
	}
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO rule (id, user_id, type, payload, sentence, source, created_at, expires_at, active)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
		r.ID, user.ID, string(r.Type), string(payload), r.Sentence, r.Source, stamp(r.CreatedAt), stampPtr(r.ExpiresAt))
	return r, err
}

// SetRuleActive switches a rule on or off. Off pauses it; it is not deleted.
func (s *Store) SetRuleActive(ctx context.Context, ruleID string, active bool) error {
	return affected(s.db.ExecContext(ctx, `UPDATE rule SET active = ? WHERE id = ?`, active, ruleID))
}

// DeleteRule removes a rule.
func (s *Store) DeleteRule(ctx context.Context, ruleID string) error {
	return affected(s.db.ExecContext(ctx, `DELETE FROM rule WHERE id = ?`, ruleID))
}

// Block is a number the agent declines.
type Block struct {
	ID        string
	Number    string
	Reason    string
	CreatedAt time.Time
	ExpiresAt *time.Time
}

// AddBlock blocks a number until `until`, or for good when it is nil.
// Blocking an already blocked number replaces the earlier block.
func (s *Store) AddBlock(ctx context.Context, msisdn, reason string, now time.Time, until *time.Time) (Block, error) {
	user, err := s.User(ctx)
	if err != nil {
		return Block{}, err
	}
	b := Block{ID: id.New(), Number: msisdn, Reason: reason, CreatedAt: now, ExpiresAt: until}
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO block (id, user_id, msisdn_hash, msisdn, reason, created_at, expires_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT (user_id, msisdn_hash) DO UPDATE SET
		   id = excluded.id, reason = excluded.reason,
		   created_at = excluded.created_at, expires_at = excluded.expires_at`,
		b.ID, user.ID, s.Hash(msisdn), msisdn, reason, stamp(now), stampPtr(until))
	return b, err
}

// Blocks lists blocks still in force, newest first.
func (s *Store) Blocks(ctx context.Context, now time.Time) ([]Block, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, msisdn, reason, created_at, expires_at FROM block
		  WHERE expires_at IS NULL OR expires_at > ? ORDER BY created_at DESC`, stamp(now))
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var out []Block
	for rows.Next() {
		var b Block
		var created string
		var expires sql.NullString
		if err := rows.Scan(&b.ID, &b.Number, &b.Reason, &created, &expires); err != nil {
			return nil, err
		}
		b.CreatedAt, b.ExpiresAt = parse(created), parsePtr(expires)
		out = append(out, b)
	}
	return out, rows.Err()
}

// BlockFor returns the block in force for a number, if there is one.
func (s *Store) BlockFor(ctx context.Context, msisdn string, now time.Time) (Block, error) {
	var b Block
	var created string
	var expires sql.NullString
	err := s.db.QueryRowContext(ctx,
		`SELECT id, msisdn, reason, created_at, expires_at FROM block
		  WHERE msisdn_hash = ? AND (expires_at IS NULL OR expires_at > ?)`,
		s.Hash(msisdn), stamp(now)).Scan(&b.ID, &b.Number, &b.Reason, &created, &expires)
	b.CreatedAt, b.ExpiresAt = parse(created), parsePtr(expires)
	return b, found(err)
}

// Unblock removes a block.
func (s *Store) Unblock(ctx context.Context, blockID string) error {
	return affected(s.db.ExecContext(ctx, `DELETE FROM block WHERE id = ?`, blockID))
}

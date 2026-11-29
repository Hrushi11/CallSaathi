package store

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
	"time"

	"github.com/neeveshjain/CallSaathi/internal/policy"
)

var now = time.Date(2026, 11, 29, 11, 0, 0, 0, time.UTC)

const (
	userNumber = "+919811122233"
	did        = "+912048565367"
)

// open returns a seeded in-memory store.
func open(t *testing.T) *Store {
	t.Helper()
	ctx := context.Background()
	s, err := Open(ctx, ":memory:", "test-pepper")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s.Close() })
	seed, err := ReadSeed(filepath.Join("..", "..", "seed", "demo.json"))
	if err != nil {
		t.Fatal(err)
	}
	if seeded, err := s.SeedIfEmpty(ctx, seed, userNumber, did, now.Add(-48*time.Hour)); err != nil || !seeded {
		t.Fatalf("seed: seeded=%v err=%v", seeded, err)
	}
	return s
}

func TestMigrationsApplyOnceAndSurviveReopen(t *testing.T) {
	ctx := context.Background()
	path := filepath.Join(t.TempDir(), "saathi.db")
	for range 2 {
		s, err := Open(ctx, path, "p")
		if err != nil {
			t.Fatal(err)
		}
		var applied int
		if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM schema_migration`).Scan(&applied); err != nil {
			t.Fatal(err)
		}
		if applied != 4 {
			t.Errorf("want 4 migrations recorded, got %d", applied)
		}
		if err := s.Close(); err != nil {
			t.Fatal(err)
		}
	}
}

func TestSeedCreatesOneUserOnce(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	u, err := s.User(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if u.Name != "Rohan" || u.MSISDN != userNumber || u.DID != did || u.Mode != policy.Backup {
		t.Errorf("unexpected user: %+v", u)
	}
	seed, _ := ReadSeed(filepath.Join("..", "..", "seed", "demo.json"))
	if seeded, err := s.SeedIfEmpty(ctx, seed, userNumber, did, now); err != nil || seeded {
		t.Errorf("a second seed should do nothing: seeded=%v err=%v", seeded, err)
	}
	contacts, err := s.Contacts(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(contacts) != 4 || !contacts[0].Priority || contacts[0].Name != "Amma" || len(contacts[0].Numbers) != 2 {
		t.Errorf("unexpected contacts: %+v", contacts)
	}
}

func TestUserMissingIsNotFound(t *testing.T) {
	s, err := Open(context.Background(), ":memory:", "p")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = s.Close() }()
	if _, err := s.User(context.Background()); !errors.Is(err, ErrNotFound) {
		t.Errorf("want ErrNotFound, got %v", err)
	}
}

func TestLookupCaller(t *testing.T) {
	ctx := context.Background()
	s := open(t)

	// Every number saved for a priority contact counts (PRI-5).
	for _, n := range []string{"+919876500011", "+911122334455"} {
		c, contact, err := s.LookupCaller(ctx, n, now)
		if err != nil {
			t.Fatal(err)
		}
		if !c.Known || !c.Priority || contact == nil || contact.Name != "Amma" {
			t.Errorf("%s: want Amma, priority; got %+v %+v", n, c, contact)
		}
	}

	c, contact, err := s.LookupCaller(ctx, "+919876543210", now)
	if err != nil {
		t.Fatal(err)
	}
	if !c.Known || c.Priority || contact.Name != "Rahul Mehta" || len(c.Groups) != 1 || c.Groups[0] != "friends" {
		t.Errorf("want Rahul, a friend, not priority; got %+v", c)
	}

	c, contact, err = s.LookupCaller(ctx, "+919700011122", now)
	if err != nil {
		t.Fatal(err)
	}
	if c.Known || contact != nil || c.NumberHash == "" || c.Blocked {
		t.Errorf("want an unknown, unblocked caller with a hash; got %+v", c)
	}

	c, _, err = s.LookupCaller(ctx, "", now)
	if err != nil || c.NumberHash != "" || c.Known {
		t.Errorf("a withheld number should be an empty caller: %+v %v", c, err)
	}
}

func TestBlocksExpireAndRepeatCallersAreNoticed(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	number := "+919700011122"
	until := now.Add(30 * 24 * time.Hour)
	if _, err := s.AddBlock(ctx, number, "scam", now, &until); err != nil {
		t.Fatal(err)
	}

	c, _, _ := s.LookupCaller(ctx, number, now.Add(time.Hour))
	if !c.Blocked || c.RepeatBlocked {
		t.Errorf("want blocked, first call since: %+v", c)
	}

	if _, err := s.StartCall(ctx, number, "", policy.Backup, now.Add(2*time.Hour)); err != nil {
		t.Fatal(err)
	}
	c, _, _ = s.LookupCaller(ctx, number, now.Add(3*time.Hour))
	if !c.RepeatBlocked {
		t.Errorf("a second call from a blocked number should be a repeat: %+v", c)
	}

	c, _, _ = s.LookupCaller(ctx, number, until.Add(time.Minute))
	if c.Blocked {
		t.Errorf("the block should have lapsed after 30 days: %+v", c)
	}

	blocks, err := s.Blocks(ctx, now.Add(time.Hour))
	if err != nil || len(blocks) != 1 || blocks[0].Number != number || blocks[0].Reason != "scam" {
		t.Fatalf("unexpected blocks: %+v %v", blocks, err)
	}
	// Blocking again replaces the earlier block instead of failing.
	if _, err := s.AddBlock(ctx, number, "user", now, nil); err != nil {
		t.Fatal(err)
	}
	blocks, _ = s.Blocks(ctx, until.Add(time.Hour))
	if len(blocks) != 1 || blocks[0].Reason != "user" || blocks[0].ExpiresAt != nil {
		t.Fatalf("want one permanent user block, got %+v", blocks)
	}
	if err := s.Unblock(ctx, blocks[0].ID); err != nil {
		t.Fatal(err)
	}
	if err := s.Unblock(ctx, blocks[0].ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("unblocking twice should be ErrNotFound, got %v", err)
	}
}

func TestRulesRoundTripToTheEngine(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	rules, err := s.Rules(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(rules) != 1 || rules[0].Sentence != "No loan or credit card calls" || rules[0].Source != "said" {
		t.Fatalf("unexpected seeded rules: %+v", rules)
	}

	expires := now.Add(12 * time.Hour)
	made, err := s.CreateRule(ctx, Rule{
		Type:      policy.NumberRule,
		Payload:   RulePayload{NumberHash: s.Hash("+919812344471"), Do: policy.AttemptPutThrough},
		Sentence:  "4471 will ring your phone from now on",
		Source:    "correction",
		CreatedAt: now,
		ExpiresAt: &expires,
	})
	if err != nil || made.ID == "" || !made.Active {
		t.Fatalf("create: %+v %v", made, err)
	}

	engine, err := s.PolicyRules(ctx)
	if err != nil || len(engine) != 2 {
		t.Fatalf("want 2 engine rules, got %+v %v", engine, err)
	}
	// Newest first.
	if engine[0].ID != made.ID || engine[0].Do != policy.AttemptPutThrough || engine[0].ExpiresAt == nil || !engine[0].ExpiresAt.Equal(expires) {
		t.Errorf("number rule did not round-trip: %+v", engine[0])
	}
	if engine[1].Type != policy.CategoryDecline || len(engine[1].Categories) != 1 || engine[1].Categories[0] != policy.Sales {
		t.Errorf("category rule did not round-trip: %+v", engine[1])
	}

	// Switching off pauses; it does not delete.
	if err := s.SetRuleActive(ctx, made.ID, false); err != nil {
		t.Fatal(err)
	}
	rules, _ = s.Rules(ctx)
	if len(rules) != 2 || rules[0].Active {
		t.Errorf("want the rule kept but paused: %+v", rules[0])
	}
	if err := s.DeleteRule(ctx, made.ID); err != nil {
		t.Fatal(err)
	}
	if err := s.DeleteRule(ctx, made.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("deleting twice should be ErrNotFound, got %v", err)
	}
}

func TestCallLifecycle(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	_, rahul, _ := s.LookupCaller(ctx, "+919876543210", now)

	callID, err := s.StartCall(ctx, "+919876543210", rahul.ID, policy.Backup, now)
	if err != nil {
		t.Fatal(err)
	}
	// A call still in progress has no outcome and is not listed.
	if calls, _ := s.Calls(ctx, 10); len(calls) != 0 {
		t.Errorf("an unfinished call should not be listed: %+v", calls)
	}

	turns := []Turn{
		{Index: 0, Speaker: "agent", Text: "Hello, I am Rohan's AI assistant on a recorded line.", StartedAt: now},
		{Index: 1, Speaker: "caller", Text: "This is Rahul. Meet at 7?", StartedAt: now.Add(5 * time.Second), Confidence: 0.91},
	}
	for _, turn := range turns {
		if err := s.AddTurn(ctx, callID, turn); err != nil {
			t.Fatal(err)
		}
	}
	if err := s.AddVerdict(ctx, callID, Verdict{TurnIndex: 1, Tier: policy.NoScam, ModelVersion: "fake-1"}); err != nil {
		t.Fatal(err)
	}
	deadline := now.Add(8 * time.Hour)
	if err := s.SaveMessage(ctx, callID, Message{Caller: "Rahul", Body: "Wants to meet at 7 pm", Deadline: &deadline}); err != nil {
		t.Fatal(err)
	}
	if err := s.FinishCall(ctx, callID, CallEnd{
		Duration:     31 * time.Second,
		Language:     "en",
		Category:     policy.FamilyFriends,
		Outcome:      policy.Message,
		DecidingRule: "default:family_friends",
		Gist:         "Wants to meet at 7 pm",
	}); err != nil {
		t.Fatal(err)
	}

	calls, err := s.Calls(ctx, 10)
	if err != nil || len(calls) != 1 {
		t.Fatalf("want one call, got %+v %v", calls, err)
	}
	if c := calls[0]; c.ContactName != "Rahul Mehta" || c.Outcome != policy.Message || c.DecidingRule != "default:family_friends" || c.Duration != 31*time.Second {
		t.Errorf("unexpected call: %+v", c)
	}

	d, err := s.Call(ctx, callID)
	if err != nil {
		t.Fatal(err)
	}
	if len(d.Turns) != 2 || d.Turns[1].Speaker != "caller" || d.Turns[1].Confidence != 0.91 {
		t.Errorf("unexpected transcript: %+v", d.Turns)
	}
	if len(d.Verdicts) != 1 || d.Verdicts[0].ModelVersion != "fake-1" {
		t.Errorf("unexpected verdicts: %+v", d.Verdicts)
	}
	if d.Message == nil || d.Message.Body != "Wants to meet at 7 pm" || d.Message.Deadline == nil || !d.Message.Deadline.Equal(deadline) {
		t.Errorf("unexpected message: %+v", d.Message)
	}

	// Deleting a call removes everything said in it.
	if err := s.DeleteCall(ctx, callID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Call(ctx, callID); !errors.Is(err, ErrNotFound) {
		t.Errorf("want ErrNotFound after delete, got %v", err)
	}
	for _, table := range []string{"call_turn", "scam_verdict", "message"} {
		var n int
		if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM `+table).Scan(&n); err != nil || n != 0 {
			t.Errorf("%s should be empty after the call is deleted: n=%d err=%v", table, n, err)
		}
	}
}

func TestCallsAreNewestFirst(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	for i, offset := range []time.Duration{0, 2 * time.Hour, time.Hour} {
		callID, err := s.StartCall(ctx, "", "", policy.Backup, now.Add(offset))
		if err != nil {
			t.Fatal(err)
		}
		if err := s.FinishCall(ctx, callID, CallEnd{Outcome: policy.Declined, DecidingRule: "default:sales", Gist: string(rune('a' + i))}); err != nil {
			t.Fatal(err)
		}
	}
	calls, err := s.Calls(ctx, 2)
	if err != nil || len(calls) != 2 {
		t.Fatalf("want the 2 newest, got %+v %v", calls, err)
	}
	if calls[0].Gist != "b" || calls[1].Gist != "c" {
		t.Errorf("want newest first (b, c), got %s, %s", calls[0].Gist, calls[1].Gist)
	}
}

// The store and the rules engine together: what the seeded user gets.
func TestSeededUserDecisions(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	rules, err := s.PolicyRules(ctx)
	if err != nil {
		t.Fatal(err)
	}
	decide := func(number string, category policy.Category) policy.Decision {
		caller, _, err := s.LookupCaller(ctx, number, now)
		if err != nil {
			t.Fatal(err)
		}
		return policy.Evaluate(policy.Context{
			Now: now, Mode: policy.Backup, Caller: caller, Category: category,
			GuardUp: true, UserReachable: true,
		}, rules)
	}

	if d := decide("+919812344471", policy.Sales); d.Action != policy.Decline || d.Rule == "default:sales" {
		t.Errorf("a sales call should be declined by the seeded rule, got %+v", d)
	}
	if d := decide("+919876500011", policy.FamilyFriends); d.Action != policy.TakeMessageAndNudge {
		t.Errorf("a missed call from Amma should be a nudged message, got %+v", d)
	}
	if d := decide("+919812344471", policy.Delivery); d.Action != policy.AttemptPutThrough {
		t.Errorf("a delivery should be put through, got %+v", d)
	}

	// A correction on that sales caller changes the next call.
	if _, err := s.CreateRule(ctx, Rule{
		Type:      policy.NumberRule,
		Payload:   RulePayload{NumberHash: s.Hash("+919812344471"), Do: policy.AttemptPutThrough},
		Sentence:  "This number will ring your phone from now on",
		Source:    "correction",
		CreatedAt: now,
	}); err != nil {
		t.Fatal(err)
	}
	rules, _ = s.PolicyRules(ctx)
	if d := decide("+919812344471", policy.Sales); d.Action != policy.AttemptPutThrough {
		t.Errorf("after the correction the same caller should be put through, got %+v", d)
	}
}

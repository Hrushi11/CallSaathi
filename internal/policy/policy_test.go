package policy

import (
	"testing"
	"time"
)

var now = time.Date(2026, 11, 29, 11, 0, 0, 0, time.UTC)

// base is an ordinary unknown caller in Backup mode with everything healthy.
func base() Context {
	return Context{
		Now:           now,
		Mode:          Backup,
		Caller:        Caller{NumberHash: "h-unknown"},
		GuardUp:       true,
		UserReachable: true,
	}
}

func at(d time.Duration) time.Time { return now.Add(d) }
func ptr(t time.Time) *time.Time   { return &t }

func declineSales() Rule {
	return Rule{ID: "r-nosales", Type: CategoryDecline, Active: true, CreatedAt: at(-48 * time.Hour), Categories: []Category{Sales}}
}

func TestDecisionOrder(t *testing.T) {
	known := Caller{NumberHash: "h-rahul", Known: true, ContactID: "c-rahul", Groups: []string{"friends"}}
	tests := []struct {
		name  string
		ctx   func() Context
		rules []Rule
		want  Decision
	}{
		{
			name: "1 likely scam ends the call, whatever else is true",
			ctx: func() Context {
				c := base()
				c.Scam, c.Caller.Priority, c.Urgent = LikelyScam, true, true
				return c
			},
			want: Decision{Action: EndAsScam, Outcome: Scam, Rule: "order:scam", Nudge: true},
		},
		{
			name: "2 a blocked number is declined",
			ctx: func() Context {
				c := base()
				c.Caller.Blocked, c.Urgent = true, true
				return c
			},
			want: Decision{Action: Decline, Outcome: Declined, Rule: "order:block"},
		},
		{
			name: "2 a repeat blocked caller gets no greeting",
			ctx: func() Context {
				c := base()
				c.Caller.Blocked, c.Caller.RepeatBlocked = true, true
				return c
			},
			want: Decision{Action: DeclineSilently, Outcome: Declined, Rule: "order:block"},
		},
		{
			name: "suspicious is withheld, not ended and not connected",
			ctx: func() Context {
				c := base()
				c.Scam, c.Category, c.Urgent = Suspicious, Delivery, true
				return c
			},
			want: Decision{Action: Withhold, Outcome: Message, Rule: "order:suspicious"},
		},
		{
			name: "senior mode withholds on one strong signal",
			ctx: func() Context {
				c := base()
				c.Senior, c.StrongSignals, c.Category = true, 1, Institution
				return c
			},
			want: Decision{Action: Withhold, Outcome: Message, Rule: "order:suspicious"},
		},
		{
			name: "outside senior mode one strong signal alone does not withhold",
			ctx: func() Context {
				c := base()
				c.StrongSignals, c.Category = 1, FamilyFriends
				return c
			},
			want: Decision{Action: TakeMessage, Outcome: Message, Rule: "default:family_friends"},
		},
		{
			name: "a stranger claiming to be family is never connected on the claim",
			ctx: func() Context {
				c := base()
				c.ClaimsIdentity, c.Urgent = true, true
				return c
			},
			want: Decision{Action: Withhold, Outcome: Message, Rule: "order:unverified_identity", Nudge: true},
		},
		{
			name: "3 a missed priority contact: message and tell the user now",
			ctx: func() Context {
				c := base()
				c.Caller = Caller{NumberHash: "h-amma", Known: true, ContactID: "c-amma", Priority: true}
				c.Mode = DND
				return c
			},
			want: Decision{Action: TakeMessageAndNudge, Outcome: Message, Rule: "order:priority", Nudge: true},
		},
		{
			name: "4 an urgent reason attempts a put-through, even in DND",
			ctx: func() Context {
				c := base()
				c.Mode, c.Urgent, c.Category = DND, true, Sales
				return c
			},
			rules: []Rule{declineSales()},
			want:  Decision{Action: AttemptPutThrough, Outcome: PutThrough, Rule: "order:urgent", Nudge: true},
		},
		{
			name: "4 the urgent override is spent after one attempt",
			ctx: func() Context {
				c := base()
				c.Urgent, c.UrgentUsed, c.Category = true, true, FamilyFriends
				return c
			},
			want: Decision{Action: TakeMessage, Outcome: Message, Rule: "default:family_friends"},
		},
		{
			name: "4 a number whose last urgent claim was false has no override",
			ctx: func() Context {
				c := base()
				c.Urgent, c.UrgentBanned, c.Category = true, true, FamilyFriends
				return c
			},
			want: Decision{Action: TakeMessage, Outcome: Message, Rule: "default:family_friends"},
		},
		{
			name: "5 a custom message for this person is delivered",
			ctx: func() Context {
				c := base()
				c.Caller, c.Category = known, FamilyFriends
				return c
			},
			rules: []Rule{{ID: "r-msg", Type: CustomMessage, Active: true, CreatedAt: at(-time.Hour), ContactID: "c-rahul", Text: "He will ring at lunch"}},
			want:  Decision{Action: DeliverCustomMessage, Outcome: Message, Rule: "r-msg", Text: "He will ring at lunch", Then: TakeMessage},
		},
		{
			name: "6 a category rule applies",
			ctx: func() Context {
				c := base()
				c.Category = Sales
				return c
			},
			rules: []Rule{declineSales()},
			want:  Decision{Action: Decline, Outcome: Declined, Rule: "r-nosales"},
		},
		{
			name: "7 a live interest opens the category the user closed",
			ctx: func() Context {
				c := base()
				c.Category = Sales
				return c
			},
			rules: []Rule{
				declineSales(),
				{ID: "r-loan", Type: CategoryAllow, Active: true, CreatedAt: at(-time.Hour), ExpiresAt: ptr(at(72 * time.Hour)), Categories: []Category{Sales}},
			},
			want: Decision{Action: OfferCallback, Outcome: Callback, Rule: "r-loan"},
		},
		{
			name: "7 an expired interest closes again by itself",
			ctx: func() Context {
				c := base()
				c.Category = Sales
				return c
			},
			rules: []Rule{
				declineSales(),
				{ID: "r-loan", Type: CategoryAllow, Active: true, CreatedAt: at(-100 * time.Hour), ExpiresAt: ptr(at(-time.Hour)), Categories: []Category{Sales}},
			},
			want: Decision{Action: Decline, Outcome: Declined, Rule: "r-nosales"},
		},
		{
			name: "8 with no rule, the category default applies",
			ctx: func() Context {
				c := base()
				c.Category = Sales
				return c
			},
			want: Decision{Action: Decline, Outcome: Declined, Rule: "default:sales"},
		},
		{
			name: "9 an unknown category becomes a message, never silence",
			ctx:  base,
			want: Decision{Action: TakeMessage, Outcome: Message, Rule: "default:unknown"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := Evaluate(tt.ctx(), tt.rules); got != tt.want {
				t.Errorf("\n got %+v\nwant %+v", got, tt.want)
			}
		})
	}
}

func TestCategoryDefaultsInEveryMode(t *testing.T) {
	type want struct {
		action Action
		nudge  bool
	}
	table := map[Category]map[Mode]want{
		FamilyFriends: {Backup: {TakeMessage, false}, ScreenUnknown: {TakeMessage, false}, DND: {TakeMessage, false}},
		Work:          {Backup: {TakeMessage, false}, ScreenUnknown: {TakeMessage, false}, DND: {TakeMessage, false}},
		Delivery:      {Backup: {AttemptPutThrough, false}, ScreenUnknown: {AttemptPutThrough, false}, DND: {TakeMessage, true}},
		Institution:   {Backup: {AttemptPutThrough, false}, ScreenUnknown: {AttemptPutThrough, false}, DND: {TakeMessage, true}},
		Sales:         {Backup: {Decline, false}, ScreenUnknown: {Decline, false}, DND: {Decline, false}},
		Recruiter:     {Backup: {TakeMessage, false}, ScreenUnknown: {TakeMessage, false}, DND: {TakeMessage, false}},
		Robocall:      {Backup: {RecordAndClassify, false}, ScreenUnknown: {RecordAndClassify, false}, DND: {RecordAndClassify, false}},
		WrongNumber:   {Backup: {EndPolitely, false}, ScreenUnknown: {EndPolitely, false}, DND: {EndPolitely, false}},
		Unknown:       {Backup: {TakeMessage, false}, ScreenUnknown: {TakeMessage, false}, DND: {TakeMessage, false}},
	}
	for cat, modes := range table {
		for mode, w := range modes {
			c := base()
			c.Category, c.Mode = cat, mode
			got := Evaluate(c, nil)
			if got.Action != w.action || got.Nudge != w.nudge {
				t.Errorf("%q in %s: got %s nudge=%v, want %s nudge=%v", cat, mode, got.Action, got.Nudge, w.action, w.nudge)
			}
		}
	}
}

// Most specific wins: person, then group, then category, then default.
// Among equals the newest wins (REL-5).
func TestConflictResolution(t *testing.T) {
	sneha := Caller{NumberHash: "h-sneha", Known: true, ContactID: "c-sneha", Groups: []string{"family"}}
	ctx := base()
	ctx.Caller, ctx.Category = sneha, Sales

	person := Rule{ID: "person", Type: CustomMessage, Active: true, CreatedAt: at(-3 * time.Hour), ContactID: "c-sneha", Text: "I will ring at lunch"}
	group := Rule{ID: "group", Type: CustomMessage, Active: true, CreatedAt: at(-time.Minute), Group: "family", Text: "In meetings till 3"}
	category := declineSales()

	if got := Evaluate(ctx, []Rule{category, group, person}); got.Rule != "person" {
		t.Errorf("person should beat a newer group rule, got %q", got.Rule)
	}
	if got := Evaluate(ctx, []Rule{category, group}); got.Rule != "group" {
		t.Errorf("group should beat category, got %q", got.Rule)
	}
	if got := Evaluate(ctx, []Rule{category}); got.Rule != "r-nosales" {
		t.Errorf("category should beat the default, got %q", got.Rule)
	}

	older := Rule{ID: "older", Type: CustomMessage, Active: true, CreatedAt: at(-5 * time.Hour), ContactID: "c-sneha", Text: "old"}
	if got := Evaluate(ctx, []Rule{older, person}); got.Rule != "person" || got.Text != "I will ring at lunch" {
		t.Errorf("among equals the newest should win, got %+v", got)
	}

	paused := person
	paused.Active = false
	if got := Evaluate(ctx, []Rule{paused, group}); got.Rule != "group" {
		t.Errorf("a paused rule should not apply, got %q", got.Rule)
	}
	expired := person
	expired.ExpiresAt = ptr(at(-time.Minute))
	if got := Evaluate(ctx, []Rule{expired, group}); got.Rule != "group" {
		t.Errorf("an expired rule should not apply, got %q", got.Rule)
	}
}

// A custom message is spoken only to a matching number. Saying "I am his
// wife" from an unknown number changes nothing (REL-3).
func TestCustomMessageNeedsAMatchingNumber(t *testing.T) {
	ctx := base()
	ctx.Category = FamilyFriends
	rules := []Rule{
		{ID: "person", Type: CustomMessage, Active: true, CreatedAt: at(-time.Hour), ContactID: "c-sneha", Text: "private"},
		{ID: "group", Type: CustomMessage, Active: true, CreatedAt: at(-time.Hour), Group: "family", Text: "private"},
	}
	if got := Evaluate(ctx, rules); got.Action == DeliverCustomMessage || got.Text != "" {
		t.Errorf("an unknown number heard a custom message: %+v", got)
	}
}

func TestACorrectionBecomesANumberRule(t *testing.T) {
	ctx := base()
	ctx.Caller.NumberHash, ctx.Category = "h-school", Sales
	rules := []Rule{
		declineSales(),
		{ID: "r-school", Type: NumberRule, Active: true, CreatedAt: at(-time.Minute), NumberHash: "h-school", Do: AttemptPutThrough},
	}
	want := Decision{Action: AttemptPutThrough, Outcome: PutThrough, Rule: "r-school"}
	if got := Evaluate(ctx, rules); got != want {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

func TestFailClosed(t *testing.T) {
	deliver := func() Context {
		c := base()
		c.Category = Delivery
		return c
	}
	c := deliver()
	c.GuardUp = false
	if got := Evaluate(c, nil); got.Action != TakeMessage || got.Rule != "fail_closed:guard" {
		t.Errorf("guard down: got %+v, want a message", got)
	}
	c = deliver()
	c.UserReachable = false
	if got := Evaluate(c, nil); got.Action != TakeMessage || got.Rule != "unreachable" || !got.Nudge {
		t.Errorf("phone off: got %+v, want a nudged message", got)
	}
	c = base()
	c.Urgent, c.GuardUp = true, false
	if got := Evaluate(c, nil); got.Action == AttemptPutThrough {
		t.Errorf("guard down must not connect even an urgent caller: %+v", got)
	}
	c = base()
	c.GuardUp, c.Caller.NumberHash = false, "h-x"
	rules := []Rule{{ID: "r", Type: CustomMessage, Active: true, CreatedAt: now, NumberHash: "h-x", Text: "hi", Do: AttemptPutThrough}}
	if got := Evaluate(c, rules); got.Action != TakeMessage {
		t.Errorf("guard down must not connect after a custom message: %+v", got)
	}
}

func TestEvaluateIsPure(t *testing.T) {
	c := base()
	c.Category = Sales
	rules := []Rule{declineSales()}
	first := Evaluate(c, rules)
	for range 50 {
		if got := Evaluate(c, rules); got != first {
			t.Fatalf("same inputs gave different decisions: %+v vs %+v", got, first)
		}
	}
}

func TestAuthorize(t *testing.T) {
	deliver := base()
	deliver.Category = Delivery
	tests := []struct {
		name string
		req  Request
		ctx  func() Context
		want Result
	}{
		{"decline is always allowed", Request{Tool: ToolDecline}, base, Result{true, "ok"}},
		{"the dialogue model cannot end a call as a scam", Request{Tool: ToolEndAsScam, By: "dialogue"}, base, Result{false, "reserved_for_guard"}},
		{"the guard can", Request{Tool: ToolEndAsScam, By: "guard"}, base, Result{true, "ok"}},
		{"a plain message is taken", Request{Tool: ToolTakeMessage, Text: "Meet at 7 pm"}, base, Result{true, "ok"}},
		{"a message carrying an OTP is refused", Request{Tool: ToolTakeMessage, Text: "the OTP is 482913"}, base, Result{false, "secret_in_message"}},
		{"put-through is allowed when the rules say so", Request{Tool: ToolPutThrough}, func() Context { return deliver }, Result{true, "ok"}},
		{"put-through is refused when the rules do not say so", Request{Tool: ToolPutThrough}, func() Context { c := base(); c.Category = Sales; return c }, Result{false, "not_permitted"}},
		{"no put-through once any scam signal is seen", Request{Tool: ToolPutThrough}, func() Context { c := deliver; c.Scam = Suspicious; return c }, Result{false, "scam_state"}},
		{"no put-through for a blocked number", Request{Tool: ToolPutThrough}, func() Context { c := deliver; c.Caller.Blocked = true; return c }, Result{false, "blocked"}},
		{"no put-through on a claimed identity", Request{Tool: ToolPutThrough}, func() Context { c := deliver; c.ClaimsIdentity = true; return c }, Result{false, "unverified_identity"}},
		{"no put-through with the guard down", Request{Tool: ToolPutThrough}, func() Context { c := deliver; c.GuardUp = false; return c }, Result{false, "guard_unavailable"}},
		{"no put-through to a phone that is off", Request{Tool: ToolPutThrough}, func() Context { c := deliver; c.UserReachable = false; return c }, Result{false, "user_unreachable"}},
		{"no put-through past the hold cap", Request{Tool: ToolPutThrough}, func() Context { c := deliver; c.HoldSeconds = 25; return c }, Result{false, "hold_cap"}},
		{"a second urgent claim is refused", Request{Tool: ToolPutThrough}, func() Context { c := base(); c.Urgent, c.UrgentUsed = true, true; return c }, Result{false, "urgency_spent"}},
		{"a callback needs an active interest", Request{Tool: ToolOfferCallback}, func() Context { c := base(); c.Category = Sales; return c }, Result{false, "no_active_interest"}},
		{"bookings are not in the prototype", Request{Tool: ToolCreateBooking}, base, Result{false, "not_available"}},
		{"an unknown tool is refused", Request{Tool: "press_key"}, base, Result{false, "unknown_tool"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := Authorize(tt.req, tt.ctx(), nil); got != tt.want {
				t.Errorf("got %+v, want %+v", got, tt.want)
			}
		})
	}
}

// Nothing a caller says changes what is permitted (I2): there is no field
// on Context for a caller's instruction, and a claimed identity only ever
// removes permissions.
func TestClaimsOnlyEverRemovePermissions(t *testing.T) {
	c := base()
	c.Category = Delivery
	if !Authorize(Request{Tool: ToolPutThrough}, c, nil).Allow {
		t.Fatal("setup: delivery should connect")
	}
	c.ClaimsIdentity = true
	if Authorize(Request{Tool: ToolPutThrough}, c, nil).Allow {
		t.Error("a claimed identity must not keep a put-through allowed")
	}
}

func TestContainsSecret(t *testing.T) {
	secret := []string{
		"the OTP is 482913",
		"my pin 4471",
		"CVV 123",
		"card number 4111 1111 1111 1111",
		"4111-1111-1111-1111",
		"the door code is 4 4 7 1",
		"password is hunter2",
		"Passcode: tiger",
	}
	for _, s := range secret {
		if !ContainsSecret(s) {
			t.Errorf("should be refused: %q", s)
		}
	}
	plain := []string{
		"",
		"Wants to meet at 7 pm",
		"Call back on 9876543210",
		"The delivery code will come by SMS",
		"Appointment on Tuesday at 11",
		"He asked for the password",
		"Order 12 boxes by the 25th",
	}
	for _, s := range plain {
		if ContainsSecret(s) {
			t.Errorf("should be allowed: %q", s)
		}
	}
}

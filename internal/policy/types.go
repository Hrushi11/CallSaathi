// Package policy is the rules engine. It holds final authority over what
// the agent may do (invariant I1, ADR-003).
//
// Everything here is a pure function of its arguments: no clock, no
// storage, no network, no model. The same inputs always give the same
// decision, which is what lets the full conflict matrix be tested. Do not
// add I/O to this package.
package policy

import "time"

// Mode decides which calls ring the handset before the agent is involved.
type Mode string

const (
	Backup        Mode = "backup"
	ScreenUnknown Mode = "screen_unknown"
	DND           Mode = "dnd"
)

// Outcome is how a handled call ends. There are exactly five (SCR-5).
type Outcome string

const (
	PutThrough Outcome = "put_through"
	Message    Outcome = "message"
	Callback   Outcome = "callback"
	Declined   Outcome = "declined"
	Scam       Outcome = "scam"
)

// Category is what kind of caller this is, as proposed by the dialogue model.
type Category string

const (
	FamilyFriends Category = "family_friends"
	Work          Category = "work"
	Delivery      Category = "delivery"
	Institution   Category = "institution"
	Sales         Category = "sales"
	Recruiter     Category = "recruiter"
	Robocall      Category = "robocall"
	WrongNumber   Category = "wrong_number"
	// Unknown means the category could not be determined.
	Unknown Category = ""
)

// ScamTier is the guard's running verdict for the call.
type ScamTier string

const (
	NoScam     ScamTier = ""
	Suspicious ScamTier = "suspicious"
	LikelyScam ScamTier = "likely"
)

// Action is what the agent should do next.
type Action string

const (
	// EndAsScam: say one neutral sentence and hang up. Block and alert.
	EndAsScam Action = "end_as_scam"
	// Decline politely.
	Decline Action = "decline"
	// DeclineSilently: a repeat call from a blocked number gets no greeting.
	DeclineSilently Action = "decline_silently"
	// TakeMessageAndNudge: a priority contact was missed; tell the user now.
	TakeMessageAndNudge Action = "take_message_and_nudge"
	// AttemptPutThrough: hold the caller and ring the user.
	AttemptPutThrough Action = "attempt_put_through"
	// DeliverCustomMessage: say Decision.Text, then do Decision.Then.
	DeliverCustomMessage Action = "deliver_custom_message"
	// TakeMessage for the next digest.
	TakeMessage Action = "take_message"
	// OfferCallback: tell the caller when to call again.
	OfferCallback Action = "offer_callback"
	// RecordAndClassify: a recorded or robotic call. Never press keys.
	RecordAndClassify Action = "record_and_classify"
	// EndPolitely: wrong number, silent or abandoned.
	EndPolitely Action = "end_politely"
	// Withhold: suspicious. Do not connect; take details and label it.
	Withhold Action = "withhold"
)

// RuleType names the kinds of rule a user can have.
type RuleType string

const (
	// CategoryDecline: "no loan or credit card calls".
	CategoryDecline RuleType = "category_decline"
	// CategoryAllow: an interest that opens a category until it expires.
	CategoryAllow RuleType = "category_allow"
	// CustomMessage: what a person or group hears.
	CustomMessage RuleType = "custom_message"
	// NumberRule: what to do with one number, e.g. after a correction.
	NumberRule RuleType = "number"
)

// Rule is one instruction from the user. Only the fields its Type uses are set.
type Rule struct {
	ID        string
	Type      RuleType
	Active    bool
	CreatedAt time.Time
	// ExpiresAt is nil for a rule with no end.
	ExpiresAt *time.Time

	// Categories is used by CategoryDecline and CategoryAllow.
	Categories []Category
	// NumberHash targets one number (NumberRule), or one person's number
	// (CustomMessage).
	NumberHash string
	// ContactID targets a saved person (CustomMessage).
	ContactID string
	// Group targets a relationship group (CustomMessage).
	Group string
	// Do is what a NumberRule does, or what follows a CustomMessage.
	Do Action
	// Text is the custom message.
	Text string
}

// Live reports whether the rule applies at the given time.
func (r Rule) Live(now time.Time) bool {
	return r.Active && (r.ExpiresAt == nil || now.Before(*r.ExpiresAt))
}

// Caller is what is known about the calling number. It comes from the
// number alone: a caller's claim about who they are never changes it.
type Caller struct {
	NumberHash string
	// Known is true when the number belongs to a saved contact.
	Known     bool
	ContactID string
	Groups    []string
	Priority  bool
	Blocked   bool
	// RepeatBlocked is true when a blocked number has called before.
	RepeatBlocked bool
}

// Context is everything about one call at one moment.
type Context struct {
	Now    time.Time
	Mode   Mode
	Senior bool
	Caller Caller

	// Scam is the guard's tier; StrongSignals counts strong signal groups.
	Scam          ScamTier
	StrongSignals int
	// GuardUp is false when the scam classifier is unavailable.
	GuardUp bool

	Category Category
	// Urgent is true when the caller gave an emergency or urgent reason.
	Urgent bool
	// UrgentUsed: this caller already had their one attempt this session.
	UrgentUsed bool
	// UrgentBanned: the user said a past claim was not urgent (30 days).
	UrgentBanned bool
	// ClaimsIdentity: the caller says they are a saved person, from a
	// number that is not theirs (SCM-10, PRI-6).
	ClaimsIdentity bool
	// UserReachable is false when the handset is off or out of coverage.
	UserReachable bool
	// HoldSeconds is how long the caller has been on hold so far.
	HoldSeconds int
}

// Decision is what Evaluate returns.
type Decision struct {
	Action Action
	// Outcome is how the call ends if the action completes.
	Outcome Outcome
	// Rule names what decided it: a rule id, or a fixed check such as
	// "order:scam" or "default:sales". Every log entry carries it (SCR-5).
	Rule string
	// Text and Then are set for DeliverCustomMessage.
	Text string
	Then Action
	// Nudge is true when the user must be told at once.
	Nudge bool
}

// HoldCapSeconds is the longest a caller may wait on hold.
const HoldCapSeconds = 25

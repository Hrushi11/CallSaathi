package policy

import (
	"regexp"
	"strings"
)

// Tool is something the dialogue model may ask to do. It can only ask:
// every request is authorised here before anything happens (I1).
type Tool string

const (
	ToolTakeMessage       Tool = "take_message"
	ToolPutThrough        Tool = "put_through"
	ToolOfferCallback     Tool = "offer_callback"
	ToolDecline           Tool = "decline"
	ToolEndAsScam         Tool = "end_as_scam"
	ToolCheckAvailability Tool = "check_availability"
	ToolCreateBooking     Tool = "create_booking"
	ToolLookupContact     Tool = "lookup_contact"
)

// Request is one tool call awaiting authorisation.
type Request struct {
	Tool Tool
	// By is "dialogue" or "guard". Only the guard may end a call as a scam.
	By string
	// Text is the message content, for take_message.
	Text string
}

// Result says whether a tool call may run. The model is told only the
// code, never the reasoning behind it: a model that could reason about
// its constraints could be argued out of them (TECH_SPEC §10).
type Result struct {
	Allow bool
	Code  string
}

func allow() Result           { return Result{Allow: true, Code: "ok"} }
func deny(code string) Result { return Result{Code: code} }

// Authorize decides whether one tool call may run for this call.
func Authorize(req Request, ctx Context, rules []Rule) Result {
	switch req.Tool {
	case ToolDecline:
		return allow()

	case ToolEndAsScam:
		if req.By != "guard" {
			return deny("reserved_for_guard")
		}
		return allow()

	case ToolTakeMessage:
		if ContainsSecret(req.Text) {
			return deny("secret_in_message")
		}
		return allow()

	case ToolPutThrough:
		return authorizePutThrough(ctx, rules)

	case ToolOfferCallback:
		if d := Evaluate(ctx, rules); d.Action == OfferCallback || d.Then == OfferCallback {
			return allow()
		}
		return deny("no_active_interest")

	case ToolCheckAvailability, ToolCreateBooking, ToolLookupContact:
		// Bookings and contact lookup are not part of the prototype.
		return deny("not_available")
	}
	return deny("unknown_tool")
}

func authorizePutThrough(ctx Context, rules []Rule) Result {
	switch {
	case ctx.Scam != NoScam || (ctx.Senior && ctx.StrongSignals >= 1):
		return deny("scam_state")
	case ctx.Caller.Blocked:
		return deny("blocked")
	case ctx.ClaimsIdentity && !ctx.Caller.Known:
		return deny("unverified_identity")
	case !ctx.GuardUp:
		return deny("guard_unavailable")
	case !ctx.UserReachable:
		return deny("user_unreachable")
	case ctx.HoldSeconds >= HoldCapSeconds:
		return deny("hold_cap")
	}
	d := Evaluate(ctx, rules)
	if d.Action == AttemptPutThrough || d.Then == AttemptPutThrough {
		return allow()
	}
	if ctx.Urgent && (ctx.UrgentUsed || ctx.UrgentBanned) {
		return deny("urgency_spent")
	}
	return deny("not_permitted")
}

var (
	// A run of 13 to 19 digits, allowing spaces or dashes: a card number.
	cardNumber = regexp.MustCompile(`(?:\d[ -]?){13,19}`)
	// A secret-sounding word near a short number: "OTP 482913", "PIN is 4471".
	secretWord = regexp.MustCompile(`(?i)\b(otp|pin|cvv|passcode|password|code)\b`)
	shortCode  = regexp.MustCompile(`\b\d(?:[ -]?\d){2,7}\b`)
	// "password is hunter2" or "password: hunter2".
	passwordIs = regexp.MustCompile(`(?i)\bpass(?:word|code)\b\s*(?:is|:|=)\s*\S+`)
)

// ContainsSecret reports whether text looks like it carries an OTP, PIN,
// card number or password. It errs towards refusing: a refused message
// costs a retry, a stored secret is a liability (REL-6).
func ContainsSecret(text string) bool {
	t := strings.TrimSpace(text)
	if t == "" {
		return false
	}
	if cardNumber.MatchString(t) || passwordIs.MatchString(t) {
		return true
	}
	return secretWord.MatchString(t) && shortCode.MatchString(t)
}

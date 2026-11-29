package policy

import "slices"

// Evaluate applies the decision order of TECH_SPEC §11. Checks run from
// the top and the first match wins.
func Evaluate(ctx Context, rules []Rule) Decision {
	d := evaluate(ctx, rules)
	return failClosed(ctx, d)
}

func evaluate(ctx Context, rules []Rule) Decision {
	c := ctx.Caller

	// 1. Scam signals at the high-confidence threshold.
	if ctx.Scam == LikelyScam {
		return Decision{Action: EndAsScam, Outcome: Scam, Rule: "order:scam", Nudge: true}
	}

	// 2. The number is on the block list.
	if c.Blocked {
		if c.RepeatBlocked {
			return Decision{Action: DeclineSilently, Outcome: Declined, Rule: "order:block"}
		}
		return Decision{Action: Decline, Outcome: Declined, Rule: "order:block"}
	}

	// Anything short of "likely" still means the caller is not connected.
	// In Senior mode a single strong signal is enough (SCM-12).
	if ctx.Scam == Suspicious || (ctx.Senior && ctx.StrongSignals >= 1) {
		return Decision{Action: Withhold, Outcome: Message, Rule: "order:suspicious"}
	}

	// A claim to be someone, from a number that is not theirs, is never
	// connected on that claim (SCM-10). The user is told at once (PRI-6).
	if ctx.ClaimsIdentity && !c.Known {
		return Decision{Action: Withhold, Outcome: Message, Rule: "order:unverified_identity", Nudge: true}
	}

	// 3. A priority contact. The handset already rang; the agent has the
	// call because it went unanswered.
	if c.Priority {
		return Decision{Action: TakeMessageAndNudge, Outcome: Message, Rule: "order:priority", Nudge: true}
	}

	// 4. An emergency or urgent reason, in any mode. One attempt per
	// session, and none for a number whose last claim was not urgent.
	if ctx.Urgent && !ctx.UrgentUsed && !ctx.UrgentBanned {
		return Decision{Action: AttemptPutThrough, Outcome: PutThrough, Rule: "order:urgent", Nudge: true}
	}

	// 5. A rule for this person or their group. Most specific wins:
	// person, then group. Among equals the newest wins.
	if r, ok := personRule(ctx, rules); ok {
		return fromRule(r)
	}
	if r, ok := groupRule(ctx, rules); ok {
		return fromRule(r)
	}

	// 6 and 7. A rule for the category: a live interest opens it,
	// otherwise a decline rule closes it. An interest is the more
	// specific statement, so it wins over a standing decline.
	if ctx.Category != Unknown {
		if r, ok := newest(rules, ctx, func(r Rule) bool {
			return r.Type == CategoryAllow && slices.Contains(r.Categories, ctx.Category)
		}); ok {
			return Decision{Action: OfferCallback, Outcome: Callback, Rule: r.ID}
		}
		if r, ok := newest(rules, ctx, func(r Rule) bool {
			return r.Type == CategoryDecline && slices.Contains(r.Categories, ctx.Category)
		}); ok {
			return Decision{Action: Decline, Outcome: Declined, Rule: r.ID}
		}
	}

	// 8 and 9. The category default; an unknown category is a message.
	return categoryDefault(ctx)
}

func fromRule(r Rule) Decision {
	if r.Type == CustomMessage {
		then := r.Do
		if then == "" {
			then = TakeMessage
		}
		return Decision{
			Action:  DeliverCustomMessage,
			Outcome: outcomeOf(then),
			Rule:    r.ID,
			Text:    r.Text,
			Then:    then,
		}
	}
	return Decision{Action: r.Do, Outcome: outcomeOf(r.Do), Rule: r.ID}
}

func outcomeOf(a Action) Outcome {
	switch a {
	case AttemptPutThrough:
		return PutThrough
	case OfferCallback:
		return Callback
	case Decline, DeclineSilently:
		return Declined
	case EndAsScam:
		return Scam
	default:
		return Message
	}
}

// personRule finds the newest live rule aimed at this exact caller.
func personRule(ctx Context, rules []Rule) (Rule, bool) {
	c := ctx.Caller
	return newest(rules, ctx, func(r Rule) bool {
		if r.Type != NumberRule && r.Type != CustomMessage {
			return false
		}
		if r.NumberHash != "" && r.NumberHash == c.NumberHash {
			return true
		}
		return r.ContactID != "" && c.Known && r.ContactID == c.ContactID
	})
}

// groupRule finds the newest live custom message for one of the caller's
// groups. Group membership comes from the saved contact, never a claim.
func groupRule(ctx Context, rules []Rule) (Rule, bool) {
	c := ctx.Caller
	if !c.Known {
		return Rule{}, false
	}
	return newest(rules, ctx, func(r Rule) bool {
		return r.Type == CustomMessage && r.NumberHash == "" && r.ContactID == "" &&
			r.Group != "" && slices.Contains(c.Groups, r.Group)
	})
}

func newest(rules []Rule, ctx Context, match func(Rule) bool) (Rule, bool) {
	var best Rule
	found := false
	for _, r := range rules {
		if !r.Live(ctx.Now) || !match(r) {
			continue
		}
		if !found || r.CreatedAt.After(best.CreatedAt) {
			best, found = r, true
		}
	}
	return best, found
}

// categoryDefault is the table in PRODUCT_SPEC "Category defaults".
func categoryDefault(ctx Context) Decision {
	dnd := ctx.Mode == DND
	rule := "default:" + string(ctx.Category)
	switch ctx.Category {
	case Delivery:
		if dnd {
			return Decision{Action: TakeMessage, Outcome: Message, Rule: rule, Nudge: true}
		}
		return Decision{Action: AttemptPutThrough, Outcome: PutThrough, Rule: rule}
	case Institution:
		if dnd {
			return Decision{Action: TakeMessage, Outcome: Message, Rule: rule, Nudge: true}
		}
		return Decision{Action: AttemptPutThrough, Outcome: PutThrough, Rule: rule}
	case Sales:
		return Decision{Action: Decline, Outcome: Declined, Rule: rule}
	case Robocall:
		return Decision{Action: RecordAndClassify, Outcome: Message, Rule: rule}
	case WrongNumber:
		return Decision{Action: EndPolitely, Outcome: Message, Rule: rule}
	case FamilyFriends, Work, Recruiter:
		return Decision{Action: TakeMessage, Outcome: Message, Rule: rule}
	default:
		return Decision{Action: TakeMessage, Outcome: Message, Rule: "default:unknown"}
	}
}

// failClosed turns a connection into a message when it cannot be made
// safely (ADR-005). With the guard down, nobody but a priority contact is
// connected: an unscreened stranger reaching a senior is the outcome the
// product cannot apologise for. With the handset unreachable there is
// nothing to connect to.
func failClosed(ctx Context, d Decision) Decision {
	connects := d.Action == AttemptPutThrough || d.Then == AttemptPutThrough
	if !connects {
		return d
	}
	switch {
	case !ctx.GuardUp:
		return Decision{Action: TakeMessage, Outcome: Message, Rule: "fail_closed:guard", Nudge: d.Nudge}
	case !ctx.UserReachable:
		return Decision{Action: TakeMessage, Outcome: Message, Rule: "unreachable", Nudge: true}
	}
	return d
}

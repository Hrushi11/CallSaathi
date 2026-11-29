package api

import (
	"net/http"
	"strings"
	"time"

	"github.com/neeveshjain/CallSaathi/internal/httpx"
	"github.com/neeveshjain/CallSaathi/internal/phone"
	"github.com/neeveshjain/CallSaathi/internal/policy"
	"github.com/neeveshjain/CallSaathi/internal/store"
)

var categories = map[string]policy.Category{
	"family_friends": policy.FamilyFriends,
	"work":           policy.Work,
	"delivery":       policy.Delivery,
	"institution":    policy.Institution,
	"sales":          policy.Sales,
	"recruiter":      policy.Recruiter,
	"robocall":       policy.Robocall,
	"wrong_number":   policy.WrongNumber,
}

// claim is what the agent has learnt about the call so far. It is the
// model's proposal; the rules engine turns it into a decision.
type claim struct {
	Category string `json:"category"`
	// Urgent: the caller gave an emergency or urgent reason.
	Urgent bool `json:"urgent"`
	// ClaimsIdentity: the caller says they are someone the user knows.
	ClaimsIdentity bool `json:"claims_identity"`
	// Scam is "", "suspicious" or "likely".
	Scam string `json:"scam"`
}

type decisionJSON struct {
	Action  string `json:"action"`
	Outcome string `json:"outcome"`
	Rule    string `json:"rule"`
	// Text is a custom message to say; Then is what follows it.
	Text string `json:"text,omitempty"`
	Then string `json:"then,omitempty"`
}

// evaluate runs the rules engine for a call. A decision to connect stands
// only when put-through is switched on and this number has not just been
// put through: otherwise it becomes a message the user is told about at once.
func (a *API) evaluate(r *http.Request, user store.User, caller policy.Caller, c claim, call store.Call) (policy.Decision, error) {
	rules, err := a.Store.PolicyRules(r.Context())
	if err != nil {
		return policy.Decision{}, err
	}
	scam := policy.NoScam
	switch c.Scam {
	case "likely":
		scam = policy.LikelyScam
	case "suspicious":
		scam = policy.Suspicious
	}
	d := policy.Evaluate(policy.Context{
		Now:            a.now(),
		Mode:           user.ModeAt(a.now()),
		Senior:         user.Senior,
		Caller:         caller,
		Scam:           scam,
		Category:       categories[c.Category],
		Urgent:         c.Urgent,
		ClaimsIdentity: c.ClaimsIdentity,
		// There is no separate scam classifier yet: the voice model's own
		// flag is all there is. See ADR-010.
		GuardUp:       true,
		UserReachable: true,
	}, rules)
	if d.Action != policy.AttemptPutThrough && d.Then != policy.AttemptPutThrough {
		return d, nil
	}
	allowed := a.PutThrough
	if allowed {
		tried, err := a.Store.ConnectedSince(r.Context(), call.CallerNumber, call.ID, a.now().Add(-connectCooldown))
		if err != nil {
			return policy.Decision{}, err
		}
		allowed = !tried
	}
	if allowed {
		return d, nil
	}
	if d.Action == policy.AttemptPutThrough {
		d.Action, d.Outcome, d.Nudge = policy.TakeMessage, policy.Message, true
	}
	if d.Then == policy.AttemptPutThrough {
		d.Then, d.Outcome = policy.TakeMessage, policy.Message
	}
	return d, nil
}

func toDecisionJSON(d policy.Decision) decisionJSON {
	return decisionJSON{string(d.Action), string(d.Outcome), d.Rule, d.Text, string(d.Then)}
}

// startCall is the agent saying "a call has arrived". The answer tells it
// who it is answering for, what is known about the number, and what the
// rules already say before a word is spoken (a blocked number is declined).
func (a *API) startCall(w http.ResponseWriter, r *http.Request) {
	var body struct {
		From string `json:"from"`
	}
	if !decode(w, r, &body) {
		return
	}
	ctx, now := r.Context(), a.now()
	user, err := a.Store.User(ctx)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	// A withheld or malformed number is an unknown caller, not an error.
	from, _ := phone.Normalize(body.From)
	caller, contact, err := a.Store.LookupCaller(ctx, from, now)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	contactID := ""
	callerJSON := map[string]any{"known": false, "priority": false, "blocked": caller.Blocked}
	if contact != nil {
		contactID = contact.ID
		callerJSON = map[string]any{
			"known": true, "name": contact.Name, "relation": contact.Relation,
			"priority": contact.Priority, "blocked": caller.Blocked,
		}
	}
	// A call that was put through moments ago and is back with the agent
	// was not answered: the handset forwarded it here again.
	bounced := false
	if ringing, err := a.Store.RingingCall(ctx, from, now.Add(-2*time.Minute)); err == nil && from != "" {
		bounced = true
		if err := a.Store.SetConnect(ctx, ringing.ID, "missed", now); err != nil {
			a.fail(w, r, err)
			return
		}
	}
	callID, err := a.Store.StartCall(ctx, from, contactID, user.ModeAt(now), now)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	d, err := a.evaluate(r, user, caller, claim{}, store.Call{ID: callID, CallerNumber: from})
	if err != nil {
		a.fail(w, r, err)
		return
	}
	audioDays, _ := retention(user)
	httpx.JSON(w, http.StatusOK, map[string]any{
		"call_id": callID,
		"bounced": bounced,
		// False when the user keeps no audio: the agent then records nothing.
		"record":   audioDays > 0,
		"user":     map[string]string{"name": user.Name, "language": user.Language},
		"caller":   callerJSON,
		"decision": toDecisionJSON(d),
	})
}

func (a *API) addTurn(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Speaker string `json:"speaker"`
		Text    string `json:"text"`
	}
	if !decode(w, r, &body) {
		return
	}
	text := strings.TrimSpace(body.Text)
	if (body.Speaker != "agent" && body.Speaker != "caller") || text == "" {
		httpx.Error(w, http.StatusBadRequest, "bad_request")
		return
	}
	// The user chose to keep no transcripts: nothing said is written down.
	if user, err := a.Store.User(r.Context()); err == nil {
		if _, transcriptDays := retention(user); transcriptDays == 0 {
			w.WriteHeader(http.StatusNoContent)
			return
		}
	}
	if err := a.Store.AppendTurn(r.Context(), r.PathValue("id"), body.Speaker, text, a.now()); err != nil {
		a.fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// callerOf rebuilds what is known about a call's number.
func (a *API) callerOf(r *http.Request) (store.User, store.CallDetail, policy.Caller, error) {
	ctx := r.Context()
	user, err := a.Store.User(ctx)
	if err != nil {
		return user, store.CallDetail{}, policy.Caller{}, err
	}
	d, err := a.Store.Call(ctx, r.PathValue("id"))
	if err != nil {
		return user, d, policy.Caller{}, err
	}
	caller, _, err := a.Store.LookupCaller(ctx, d.CallerNumber, d.StartedAt)
	return user, d, caller, err
}

// decide is the agent asking "given what I have learnt, what do I do?".
func (a *API) decide(w http.ResponseWriter, r *http.Request) {
	var body claim
	if !decode(w, r, &body) {
		return
	}
	user, call, caller, err := a.callerOf(r)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	d, err := a.evaluate(r, user, caller, body, call.Call)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, toDecisionJSON(d))
}

// finishCall records how the call ended. The outcome and the deciding
// rule come from the rules engine, not from the agent's say-so.
func (a *API) finishCall(w http.ResponseWriter, r *http.Request) {
	var body struct {
		claim
		Gist           string `json:"gist"`
		CallerName     string `json:"caller_name"`
		Message        string `json:"message"`
		CallbackNumber string `json:"callback_number"`
		Claimed        string `json:"claimed"`
		AskedFor       string `json:"asked_for"`
		DurationSec    int    `json:"duration_sec"`
		Language       string `json:"language"`
	}
	if !decode(w, r, &body) {
		return
	}
	ctx, now := r.Context(), a.now()
	user, call, caller, err := a.callerOf(r)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	d, err := a.evaluate(r, user, caller, body.claim, call.Call)
	if err != nil {
		a.fail(w, r, err)
		return
	}

	// A message or gist carrying an OTP, PIN, card number or password is
	// never stored (REL-6). The call is still logged.
	gist, message := strings.TrimSpace(body.Gist), strings.TrimSpace(body.Message)
	withheld := false
	if policy.ContainsSecret(gist) {
		gist, withheld = "", true
	}
	if message != "" {
		if !policy.Authorize(policy.Request{Tool: policy.ToolTakeMessage, Text: message}, policy.Context{}, nil).Allow {
			message, withheld = "", true
		}
	}
	if message != "" && d.Outcome != policy.Declined && d.Outcome != policy.Scam {
		callback, _ := phone.Normalize(body.CallbackNumber)
		if callback == call.CallerNumber {
			callback = ""
		}
		if err := a.Store.SaveMessage(ctx, call.ID, store.Message{
			Caller: strings.TrimSpace(body.CallerName), Body: message, CallbackNumber: callback,
		}); err != nil {
			a.fail(w, r, err)
			return
		}
	}

	end := store.CallEnd{
		Duration:     time.Duration(body.DurationSec) * time.Second,
		Language:     body.Language,
		Category:     categories[body.Category],
		Outcome:      d.Outcome,
		DecidingRule: d.Rule,
		Gist:         gist,
	}
	switch body.Scam {
	case "likely":
		end.ScamTier = policy.LikelyScam
	case "suspicious":
		end.ScamTier = policy.Suspicious
	}
	if end.ScamTier != policy.NoScam {
		end.ScamClaimed, end.ScamAskedFor = strings.TrimSpace(body.Claimed), strings.TrimSpace(body.AskedFor)
	}
	if d.Action == policy.EndAsScam && call.CallerNumber != "" {
		until := now.Add(30 * 24 * time.Hour)
		if _, err := a.Store.AddBlock(ctx, call.CallerNumber, "scam", now, &until); err != nil {
			a.fail(w, r, err)
			return
		}
	}
	if err := a.Store.FinishCall(ctx, call.ID, end); err != nil {
		a.fail(w, r, err)
		return
	}
	// From here Exotel's flow asks whether to ring the user (passthru).
	connecting := d.Action == policy.AttemptPutThrough || d.Then == policy.AttemptPutThrough
	if connecting {
		if err := a.Store.SetConnect(ctx, call.ID, "ringing", now); err != nil {
			a.fail(w, r, err)
			return
		}
	}
	if a.Log != nil {
		a.Log.Info("call finished", "call_id", call.ID, "outcome", string(d.Outcome),
			"rule", d.Rule, "duration_s", body.DurationSec, "content_withheld", withheld)
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"outcome": string(d.Outcome), "rule": d.Rule, "content_withheld": withheld,
	})
}

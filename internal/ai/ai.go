// Package ai is everything the backend asks a model to do: turn speech
// into text, speech from text, an instruction into proposed rules, and a
// call's transcript into a scam verdict.
//
// A model here only ever proposes. What it returns is checked and applied
// by internal/api and decided by internal/policy (invariant I1): nothing
// in this package can change a rule, connect a call or end one.
//
// Vendors (ADR-010): Deepgram for speech recognition, OpenAI for
// understanding, the scam check and speech. Text and audio sent here
// leave India; that departure from the specs is recorded in the ADR.
package ai

import (
	"context"
	"errors"
)

// ErrNotConfigured is returned when the key for a vendor is missing.
var ErrNotConfigured = errors.New("ai: not configured")

// Transcriber turns recorded speech into text.
type Transcriber interface {
	// Transcribe returns what was said. contentType is the audio's MIME type.
	Transcribe(ctx context.Context, audio []byte, contentType string) (string, error)
}

// Speaker turns text into speech.
type Speaker interface {
	// Speak returns audio and its MIME type. voice is "woman" or "man".
	Speak(ctx context.Context, text, voice string) ([]byte, string, error)
}

// ActionKind names one thing the user asked for.
type ActionKind string

const (
	// DeclineCategory: "no loan or credit card calls".
	DeclineCategory ActionKind = "decline_category"
	// AllowCategory: "I'm looking for a job, let recruiters leave details".
	AllowCategory ActionKind = "allow_category"
	// PersonRule: what to do when one saved person calls.
	PersonRule ActionKind = "person_rule"
	// CustomMessage: something to say to a person or a group.
	CustomMessage ActionKind = "custom_message"
	// SetPriority: a person always rings, or stops always ringing.
	SetPriority ActionKind = "set_priority"
	// Quiet: Do Not Disturb for a while.
	Quiet ActionKind = "quiet"
	// EndQuiet: stop Do Not Disturb now.
	EndQuiet ActionKind = "end_quiet"
	// Fact: something to remember that is not a rule.
	Fact ActionKind = "fact"
)

// Action is one proposed change, in the model's terms. internal/api
// resolves names to saved people and refuses what the rules do not allow.
type Action struct {
	Kind ActionKind `json:"kind"`
	// Categories for DeclineCategory and AllowCategory.
	Categories []string `json:"categories"`
	// Person is a name as the user said it; Group is a relationship group.
	Person string `json:"person"`
	Group  string `json:"group"`
	// Do is "put_through", "take_message", "offer_callback" or "decline".
	Do string `json:"do"`
	// Text is the custom message, or the fact.
	Text string `json:"text"`
	// Priority for SetPriority.
	Priority bool `json:"priority"`
	// Minutes for Quiet; Days until an AllowCategory closes (0: no end).
	Minutes int `json:"minutes"`
	Days    int `json:"days"`
	// Section for Fact: hours, routines, interests or expected.
	Section string `json:"section"`
	// Sentence is the change as the agent would say it back, in the first
	// person: "I'll decline loan and credit card calls".
	Sentence string `json:"sentence"`
}

// Proposal is what the model made of one instruction.
type Proposal struct {
	// Actions is empty when nothing could be made of it.
	Actions []Action `json:"actions"`
	// Refusal is set when the user asked for something never allowed, with
	// the reason in one plain sentence.
	Refusal string `json:"refusal"`
	Reason  string `json:"reason"`
}

// Known is what the interpreter may know about the user's world: only
// names and groups, never numbers.
type Known struct {
	UserName string
	People   []string
	Language string
}

// Interpreter turns one instruction into proposed changes.
type Interpreter interface {
	Interpret(ctx context.Context, text string, known Known) (Proposal, error)
}

// Line is one thing said on a call.
type Line struct {
	Speaker string // "agent" or "caller"
	Text    string
}

// Verdict is the scam check's view of a call so far.
type Verdict struct {
	// Tier is "", "suspicious" or "likely".
	Tier string `json:"tier"`
	// Signals are the signal groups heard: authority, threat, credential,
	// money, secrecy, remote_access, channel_switch.
	Signals []string `json:"signals"`
}

// Guard judges whether a call is a scam, independently of the model that
// is holding the conversation.
type Guard interface {
	Classify(ctx context.Context, lines []Line) (Verdict, error)
	// Version names the model, for the record kept with each verdict.
	Version() string
}

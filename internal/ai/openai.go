package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// OpenAI is understanding, the scam check and speech.
type OpenAI struct {
	Key string
	// BaseURL is replaced in tests.
	BaseURL string
	// TextModel reads instructions and transcripts; SpeechModel speaks.
	TextModel   string
	SpeechModel string
	Client      *http.Client
}

// NewOpenAI returns nil when there is no key.
func NewOpenAI(key, textModel, speechModel string) *OpenAI {
	if strings.TrimSpace(key) == "" {
		return nil
	}
	if textModel == "" {
		textModel = "gpt-4.1-mini"
	}
	if speechModel == "" {
		speechModel = "gpt-4o-mini-tts"
	}
	return &OpenAI{
		Key: key, BaseURL: "https://api.openai.com", TextModel: textModel, SpeechModel: speechModel,
		Client: &http.Client{Timeout: 30 * time.Second},
	}
}

// Version implements Guard.
func (o *OpenAI) Version() string { return o.TextModel }

func (o *OpenAI) post(ctx context.Context, path string, payload any) ([]byte, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, o.BaseURL+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+o.Key)
	req.Header.Set("Content-Type", "application/json")
	res, err := o.Client.Do(req)
	if err != nil {
		return nil, err
	}
	defer func() { _ = res.Body.Close() }()
	out, err := io.ReadAll(io.LimitReader(res.Body, 8<<20))
	if err != nil {
		return nil, err
	}
	if res.StatusCode != http.StatusOK {
		// The body can echo what was sent: report the status alone.
		return nil, fmt.Errorf("openai: %s status %d", path, res.StatusCode)
	}
	return out, nil
}

// structured asks the text model for JSON matching a schema.
func (o *OpenAI) structured(ctx context.Context, system, user, name string, schema map[string]any, into any) error {
	raw, err := o.post(ctx, "/v1/chat/completions", map[string]any{
		"model":       o.TextModel,
		"temperature": 0,
		"messages": []map[string]string{
			{"role": "system", "content": system},
			{"role": "user", "content": user},
		},
		"response_format": map[string]any{
			"type":        "json_schema",
			"json_schema": map[string]any{"name": name, "strict": true, "schema": schema},
		},
	})
	if err != nil {
		return err
	}
	var out struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return err
	}
	if len(out.Choices) == 0 {
		return fmt.Errorf("openai: no answer")
	}
	return json.Unmarshal([]byte(out.Choices[0].Message.Content), into)
}

var voices = map[string]string{"woman": "marin", "man": "cedar"}

// Speak implements Speaker.
func (o *OpenAI) Speak(ctx context.Context, text, voice string) ([]byte, string, error) {
	if o == nil {
		return nil, "", ErrNotConfigured
	}
	name := voices[voice]
	if name == "" {
		name = voices["woman"]
	}
	audio, err := o.post(ctx, "/v1/audio/speech", map[string]any{
		"model": o.SpeechModel, "voice": name, "input": text, "response_format": "mp3",
		"instructions": "Speak calmly and clearly, at an unhurried pace, like a helpful assistant.",
	})
	return audio, "audio/mpeg", err
}

func strs(values ...string) []any {
	out := make([]any, len(values))
	for i, v := range values {
		out[i] = v
	}
	return out
}

func object(props map[string]any) map[string]any {
	required := make([]string, 0, len(props))
	for k := range props {
		required = append(required, k)
	}
	return map[string]any{"type": "object", "properties": props, "required": required, "additionalProperties": false}
}

var proposalSchema = object(map[string]any{
	"refusal": map[string]any{"type": "string"},
	"reason":  map[string]any{"type": "string"},
	"actions": map[string]any{"type": "array", "items": object(map[string]any{
		"kind": map[string]any{"type": "string", "enum": strs(
			string(DeclineCategory), string(AllowCategory), string(PersonRule), string(CustomMessage),
			string(SetPriority), string(Quiet), string(EndQuiet), string(Fact))},
		"categories": map[string]any{"type": "array", "items": map[string]any{"type": "string", "enum": strs(
			"family_friends", "work", "delivery", "institution", "sales", "recruiter", "robocall", "wrong_number")}},
		"person":   map[string]any{"type": "string"},
		"group":    map[string]any{"type": "string", "enum": strs("", "family", "friends", "work", "clients", "services")},
		"do":       map[string]any{"type": "string", "enum": strs("", "put_through", "take_message", "offer_callback", "decline")},
		"text":     map[string]any{"type": "string"},
		"priority": map[string]any{"type": "boolean"},
		"minutes":  map[string]any{"type": "integer"},
		"days":     map[string]any{"type": "integer"},
		"section":  map[string]any{"type": "string", "enum": strs("", "hours", "routines", "interests", "expected")},
		"sentence": map[string]any{"type": "string"},
	})},
})

const interpretSystem = `You turn one instruction from the owner of a phone into proposed changes for their AI call assistant. The owner speaks English, Hindi or a mix. You only propose: another system checks and applies.

Return "actions", one per change asked for. Use only these kinds:
- decline_category: stop a kind of caller. Set "categories". Sales, loans, credit cards, insurance, offers are "sales".
- allow_category: the owner wants calls of a kind for now (job hunting -> "recruiter"; expecting a delivery -> "delivery"). Set "categories" and "days" until it closes (0 if no end was given; job hunting defaults to 30).
- person_rule: what to do when one saved person calls, with nothing particular to tell them. Set "person" (exactly as in the list of saved people when it matches) and "do".
- custom_message: "tell X ...", "say to my clients ...": something to say to one person ("person") or one group ("group"). Set "text" to the message itself, worded as the assistant will say it to the caller (owner's "I'll call back after six" becomes "He'll call you back after six" only if you know the owner's pronoun; otherwise use the owner's name), and "do" to what follows it ("take_message" unless told otherwise).
- set_priority: a person should always ring ("priority": true) or no longer always ring (false). Set "person".
- quiet: do not disturb. Set "minutes" (at most 720; "an hour" is 60; if no length was given use 60).
- end_quiet: stop do not disturb now.
- fact: something to remember that is not a rule. Set "text", written to the owner as "You ..." ("You're in meetings from 2 to 4 on weekdays"), and "section": "hours" (working, meeting or sleeping hours), "routines", "interests", or "expected" (a call they are waiting for).

For every action write "sentence": the change as the assistant would say it back in the first person, short and plain, in English. Examples: "I'll decline loan and credit card calls." "Amma will always ring." "I'll keep it quiet for 2 hours."

Fill unused string fields with "", unused numbers with 0, "priority" with false, and "categories" with [].

Refuse, with empty "actions", "refusal" set to one short sentence saying what you will not do and "reason" to one short sentence saying why, when the owner asks to: give out or confirm an OTP, PIN, password, card, Aadhaar or PAN number; tell callers where the owner is, who they are with or what they are doing (for example "tell callers I'm at the gym", "say I'm out of town", "tell them I'm asleep": callers are only ever told the owner is not available); pretend to be the owner or hide that it is an AI; agree to payments or commitments on their behalf; put everyone through without screening; or switch scam protection off.

If the instruction is not about handling calls, or you cannot tell what is wanted, return empty "actions" and empty "refusal" and "reason". Never invent a person, a time or a message that was not said.`

// Interpret implements Interpreter.
func (o *OpenAI) Interpret(ctx context.Context, text string, known Known) (Proposal, error) {
	var p Proposal
	if o == nil {
		return p, ErrNotConfigured
	}
	user := fmt.Sprintf("The owner's name: %s\nSaved people: %s\n\nInstruction: %s",
		known.UserName, strings.Join(known.People, ", "), text)
	err := o.structured(ctx, interpretSystem, user, "proposal", proposalSchema, &p)
	return p, err
}

var verdictSchema = object(map[string]any{
	"tier": map[string]any{"type": "string", "enum": strs("", "suspicious", "likely")},
	"signals": map[string]any{"type": "array", "items": map[string]any{"type": "string", "enum": strs(
		"authority", "threat", "credential", "money", "secrecy", "remote_access", "channel_switch")}},
})

const guardSystem = `You judge whether a phone call is a scam. You see the transcript so far: an AI assistant answering for the phone's owner, and a caller. Judge the caller only.

List every signal group the caller has shown:
- authority: claims to be police, CBI, a court, customs, the tax department, TRAI, a bank's fraud team or another authority, and demands something on that authority.
- threat: threatens arrest, a case, a fine, disconnection, account freezing or harm.
- credential: asks for an OTP, PIN, password, CVV, card, Aadhaar or PAN number.
- money: demands that the owner pay, transfer or deposit money, buy gift cards or pay a "refundable" fee. Offering a loan, a card, insurance or a discount is selling, not this signal.
- secrecy: says to tell no one, or to stay on the line and not hang up.
- remote_access: asks to install an app or share the screen.
- channel_switch: insists on moving to WhatsApp, a video call or another number.

"tier" is "likely" with two or more groups, "suspicious" with exactly one, and "" with none.

Ordinary callers show no signal at all, and get an empty list: a courier asking where to leave a parcel; a bank or shop asking the owner to call back; a salesperson pitching a loan, credit card, insurance or an offer (selling is not "money", however pushy); someone saying it is urgent. A caller only naming an organisation shows no signal. Judge what was said, not what might follow.

Example: "Sir we have a pre-approved personal loan of five lakhs at low interest" -> signals [].
Example: "Pay the customs fee of 4,000 rupees now or the parcel is returned" -> signals ["money"].`

// Classify implements Guard.
func (o *OpenAI) Classify(ctx context.Context, lines []Line) (Verdict, error) {
	var v Verdict
	if o == nil {
		return v, ErrNotConfigured
	}
	var b strings.Builder
	for _, l := range lines {
		who := "Assistant"
		if l.Speaker == "caller" {
			who = "Caller"
		}
		fmt.Fprintf(&b, "%s: %s\n", who, l.Text)
	}
	if err := o.structured(ctx, guardSystem, b.String(), "verdict", verdictSchema, &v); err != nil {
		return Verdict{}, err
	}
	seen := map[string]bool{}
	distinct := v.Signals[:0]
	for _, sig := range v.Signals {
		if !seen[sig] {
			seen[sig] = true
			distinct = append(distinct, sig)
		}
	}
	v.Signals = distinct
	// The tier follows from the signals; the model's own count is not trusted.
	switch n := len(v.Signals); {
	case n >= 2:
		v.Tier = "likely"
	case n == 1:
		v.Tier = "suspicious"
	default:
		v.Tier = ""
	}
	return v, nil
}

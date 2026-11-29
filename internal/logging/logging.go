// Package logging provides the only logger the backend uses.
//
// Invariant I6: no call content enters logs. Transcripts, audio, gists and
// phone numbers live only in the store. The handler here drops any
// attribute whose key names content, so a careless log line cannot leak it.
package logging

import (
	"context"
	"io"
	"log/slog"
	"strings"
)

// forbidden lists attribute keys that would carry call content or identity.
// Log identifiers (call_id, rule_id), timings and versions instead.
var forbidden = []string{
	"transcript", "text", "utterance", "audio", "recording", "gist",
	"message", "body", "reply", "summary", "msisdn", "number", "phone",
	"name", "prompt",
}

// Forbidden reports whether an attribute key must never be logged.
func Forbidden(key string) bool {
	k := strings.ToLower(key)
	for _, f := range forbidden {
		if k == f || strings.HasSuffix(k, "_"+f) || strings.HasPrefix(k, f+"_") {
			return true
		}
	}
	return false
}

type handler struct{ inner slog.Handler }

func (h handler) Enabled(ctx context.Context, l slog.Level) bool { return h.inner.Enabled(ctx, l) }

func (h handler) Handle(ctx context.Context, r slog.Record) error {
	clean := slog.NewRecord(r.Time, r.Level, r.Message, r.PC)
	r.Attrs(func(a slog.Attr) bool {
		clean.AddAttrs(scrub(a))
		return true
	})
	return h.inner.Handle(ctx, clean)
}

func (h handler) WithAttrs(attrs []slog.Attr) slog.Handler {
	out := make([]slog.Attr, 0, len(attrs))
	for _, a := range attrs {
		out = append(out, scrub(a))
	}
	return handler{h.inner.WithAttrs(out)}
}

func (h handler) WithGroup(name string) slog.Handler { return handler{h.inner.WithGroup(name)} }

func scrub(a slog.Attr) slog.Attr {
	if Forbidden(a.Key) {
		return slog.String(a.Key, "[withheld]")
	}
	if a.Value.Kind() == slog.KindGroup {
		group := a.Value.Group()
		out := make([]any, 0, len(group))
		for _, g := range group {
			out = append(out, scrub(g))
		}
		return slog.Group(a.Key, out...)
	}
	return a
}

// New returns a JSON logger that withholds content-bearing attributes.
func New(w io.Writer) *slog.Logger {
	return slog.New(handler{slog.NewJSONHandler(w, nil)})
}

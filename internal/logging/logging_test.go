package logging

import (
	"bytes"
	"log/slog"
	"strings"
	"testing"
)

func TestContentNeverReachesTheLog(t *testing.T) {
	var buf bytes.Buffer
	log := New(&buf)
	log.Info("call finished",
		"call_id", "c1",
		"duration_ms", 31000,
		"transcript", "This is the police",
		"caller_msisdn", "+919876543210",
		slog.Group("turn", "index", 2, "text", "Transfer the money"),
	)
	log.With("gist", "Wants to meet at 7").Info("stored")
	out := buf.String()
	for _, leaked := range []string{"police", "9876543210", "Transfer", "meet at 7"} {
		if strings.Contains(out, leaked) {
			t.Errorf("log leaked %q: %s", leaked, out)
		}
	}
	for _, kept := range []string{`"call_id":"c1"`, `"duration_ms":31000`, `"index":2`} {
		if !strings.Contains(out, kept) {
			t.Errorf("log lost %s: %s", kept, out)
		}
	}
}

func TestForbiddenKeys(t *testing.T) {
	for _, k := range []string{"transcript", "caller_msisdn", "text", "message_body", "Gist"} {
		if !Forbidden(k) {
			t.Errorf("%q should be forbidden", k)
		}
	}
	for _, k := range []string{"call_id", "rule_id", "outcome", "duration_ms", "tier", "context"} {
		if Forbidden(k) {
			t.Errorf("%q should be allowed", k)
		}
	}
}

package id

import (
	"regexp"
	"testing"
	"time"
)

func TestNewIsUUIDv7AndTimeOrdered(t *testing.T) {
	re := regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)
	base := time.Date(2026, 11, 29, 10, 0, 0, 0, time.UTC)
	a := newAt(base)
	b := newAt(base.Add(time.Second))
	if !re.MatchString(a) || !re.MatchString(b) {
		t.Fatalf("not UUIDv7: %s %s", a, b)
	}
	if a >= b {
		t.Errorf("ids are not time-ordered: %s !< %s", a, b)
	}
	first, second := New(), New()
	if first == second {
		t.Error("two ids were equal")
	}
}

func TestHashNumberIsKeyedAndStable(t *testing.T) {
	a := HashNumber("pepper", "+919876543210")
	if a != HashNumber("pepper", "+919876543210") {
		t.Error("hash is not stable")
	}
	if a == HashNumber("other", "+919876543210") {
		t.Error("hash ignores the pepper")
	}
	if a == HashNumber("pepper", "+919876543211") {
		t.Error("different numbers hash the same")
	}
	if len(a) != 64 {
		t.Errorf("want a 64-char hex digest, got %d", len(a))
	}
}

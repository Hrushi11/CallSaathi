// Package id makes identifiers and one-way hashes of phone numbers.
package id

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"time"
)

// New returns a UUIDv7: time-ordered, so rows sort by creation (TECH_SPEC §13).
func New() string { return newAt(time.Now()) }

func newAt(t time.Time) string {
	var b [16]byte
	ms := uint64(t.UnixMilli())
	b[0] = byte(ms >> 40)
	b[1] = byte(ms >> 32)
	b[2] = byte(ms >> 24)
	b[3] = byte(ms >> 16)
	b[4] = byte(ms >> 8)
	b[5] = byte(ms)
	if _, err := rand.Read(b[6:]); err != nil {
		panic(err) // the system has no randomness; nothing sensible to do
	}
	b[6] = (b[6] & 0x0f) | 0x70 // version 7
	b[8] = (b[8] & 0x3f) | 0x80 // variant
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])
}

// HashNumber returns a keyed hash of an E.164 number, used wherever the
// identity of a number is needed but not the number itself.
func HashNumber(pepper, e164 string) string {
	mac := hmac.New(sha256.New, []byte(pepper))
	mac.Write([]byte(e164))
	return hex.EncodeToString(mac.Sum(nil))
}

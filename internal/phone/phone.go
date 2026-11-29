// Package phone normalises Indian phone numbers to E.164.
package phone

import (
	"fmt"
	"strings"
)

// Normalize returns a number in E.164 form. It accepts what people and
// telephony providers actually send for Indian numbers:
//
//	+912048565367, 912048565367, 02048565367, 2048565367, 020-4856-5367
//
// Spaces, dashes and brackets are ignored. A number already carrying a
// "+" and a country code other than India's is returned as it is.
func Normalize(raw string) (string, error) {
	var digits strings.Builder
	plus := strings.HasPrefix(strings.TrimSpace(raw), "+")
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			digits.WriteRune(r)
		}
	}
	d := digits.String()
	switch {
	case d == "":
		return "", fmt.Errorf("phone: %q has no digits", raw)
	case plus:
		if len(d) < 8 || len(d) > 15 {
			return "", fmt.Errorf("phone: %q is not a valid E.164 number", raw)
		}
		return "+" + d, nil
	case len(d) == 12 && strings.HasPrefix(d, "91"):
		return "+" + d, nil
	case len(d) == 11 && strings.HasPrefix(d, "0"):
		// National format with the trunk prefix: 0 + STD code + number,
		// or 0 + a ten-digit mobile.
		return "+91" + d[1:], nil
	case len(d) == 10:
		return "+91" + d, nil
	}
	return "", fmt.Errorf("phone: cannot tell which country %q belongs to", raw)
}

// National returns an Indian E.164 number the way it is dialled inside
// India, with the trunk prefix: +912048565367 becomes 02048565367. Other
// numbers are returned unchanged.
func National(e164 string) string {
	if strings.HasPrefix(e164, "+91") && len(e164) == 13 {
		return "0" + e164[3:]
	}
	return e164
}

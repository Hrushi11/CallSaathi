package phone

import "testing"

func TestNormalize(t *testing.T) {
	good := map[string]string{
		"02048565367":       "+912048565367",
		"020-4856-5367":     "+912048565367",
		"+912048565367":     "+912048565367",
		"912048565367":      "+912048565367",
		"2048565367":        "+912048565367",
		"9876543210":        "+919876543210",
		"09876543210":       "+919876543210",
		"+91 98765 43210":   "+919876543210",
		"(+91) 98765-43210": "+919876543210",
		"+1 737 221 2163":   "+17372212163",
	}
	for in, want := range good {
		got, err := Normalize(in)
		if err != nil || got != want {
			t.Errorf("Normalize(%q) = %q, %v; want %q", in, got, err, want)
		}
	}
	for _, bad := range []string{"", "abc", "12345", "+12", "123456789012345678"} {
		if got, err := Normalize(bad); err == nil {
			t.Errorf("Normalize(%q) = %q, want an error", bad, got)
		}
	}
}

func TestNational(t *testing.T) {
	if got := National("+912048565367"); got != "02048565367" {
		t.Errorf("got %q", got)
	}
	if got := National("+17372212163"); got != "+17372212163" {
		t.Errorf("a non-Indian number should be unchanged, got %q", got)
	}
}

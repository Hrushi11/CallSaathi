package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadDotEnvDoesNotOverrideEnvironment(t *testing.T) {
	path := filepath.Join(t.TempDir(), ".env")
	body := "# comment\nADDR=:9999\nAPP_API_TOKEN=\"from-file\"\n\nBROKEN LINE\n"
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("ADDR", ":1234")
	// Setenv registers the restore; Unsetenv then makes it absent for the test.
	t.Setenv("APP_API_TOKEN", "")
	if err := os.Unsetenv("APP_API_TOKEN"); err != nil {
		t.Fatal(err)
	}
	if err := LoadDotEnv(path); err != nil {
		t.Fatal(err)
	}
	if got := os.Getenv("ADDR"); got != ":1234" {
		t.Errorf("ADDR = %q, want the value already in the environment", got)
	}
	if got := os.Getenv("APP_API_TOKEN"); got != "from-file" {
		t.Errorf("APP_API_TOKEN = %q, want from-file", got)
	}
}

func TestLoadDotEnvMissingFileIsFine(t *testing.T) {
	if err := LoadDotEnv(filepath.Join(t.TempDir(), "nope")); err != nil {
		t.Fatal(err)
	}
}

func TestFromEnvNamesWhatIsMissing(t *testing.T) {
	t.Setenv("APP_API_TOKEN", "")
	t.Setenv("HASH_PEPPER", "")
	if _, err := FromEnv(); err == nil {
		t.Fatal("want an error naming the missing settings")
	}
	t.Setenv("APP_API_TOKEN", "t")
	t.Setenv("AGENT_API_TOKEN", "a")
	t.Setenv("HASH_PEPPER", "p")
	c, err := FromEnv()
	if err != nil {
		t.Fatal(err)
	}
	if c.Addr != ":3000" || c.DBPath != "data/saathi.db" {
		t.Errorf("unexpected defaults: %+v", c)
	}
}

func TestNumbersAreNormalised(t *testing.T) {
	t.Setenv("APP_API_TOKEN", "t")
	t.Setenv("AGENT_API_TOKEN", "a")
	t.Setenv("HASH_PEPPER", "p")
	t.Setenv("EXOTEL_NUMBER", "02048565367")
	t.Setenv("USER_MSISDN", "98765 43210")
	c, err := FromEnv()
	if err != nil {
		t.Fatal(err)
	}
	if c.AgentNumber != "+912048565367" || c.UserMSISDN != "+919876543210" {
		t.Errorf("got agent=%q user=%q", c.AgentNumber, c.UserMSISDN)
	}
	t.Setenv("USER_MSISDN", "12345")
	if _, err := FromEnv(); err == nil {
		t.Error("a malformed number should be reported, not accepted")
	}
}

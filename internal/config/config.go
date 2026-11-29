// Package config reads the prototype's settings from the environment.
// Secrets never live in the repository: copy .env.example to .env.
package config

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"strings"
)

// Config is everything the single binary needs to start.
type Config struct {
	// Env is "dev" or "prod". The prototype only runs as "dev".
	Env string
	// Addr is the listen address, e.g. ":3000".
	Addr string
	// DBPath is the SQLite file.
	DBPath string
	// RecordingsDir holds call audio. Demo data only: it is not encrypted.
	RecordingsDir string
	// SeedPath is the JSON file describing the one demo user.
	SeedPath string
	// AppAPIToken is the static bearer token the app sends.
	AppAPIToken string
	// HashPepper is mixed into phone-number hashes.
	HashPepper string
	// PublicWebhookURL is the public HTTPS base URL Twilio calls (ngrok).
	PublicWebhookURL string
	// Twilio credentials and the number calls are forwarded to.
	TwilioAccountSID string
	TwilioAuthToken  string
	TwilioNumber     string
	// UserMSISDN is the demo user's own mobile, for put-through.
	UserMSISDN string
}

// LoadDotEnv sets variables from a KEY=VALUE file without overriding ones
// already present in the environment. A missing file is not an error.
func LoadDotEnv(path string) error {
	f, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, value, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		key = strings.TrimSpace(key)
		value = strings.Trim(strings.TrimSpace(value), `"'`)
		if _, set := os.LookupEnv(key); !set {
			if err := os.Setenv(key, value); err != nil {
				return err
			}
		}
	}
	return sc.Err()
}

func get(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return fallback
}

// FromEnv builds a Config and checks what must be present to start.
// Twilio and vendor settings are optional until a real call is placed.
func FromEnv() (Config, error) {
	c := Config{
		Env:              get("ENV", "dev"),
		Addr:             get("ADDR", ":3000"),
		DBPath:           get("DB_PATH", "data/saathi.db"),
		RecordingsDir:    get("RECORDINGS_DIR", "data/recordings"),
		SeedPath:         get("SEED_PATH", "seed/demo.json"),
		AppAPIToken:      get("APP_API_TOKEN", ""),
		HashPepper:       get("HASH_PEPPER", ""),
		PublicWebhookURL: get("PUBLIC_WEBHOOK_URL", ""),
		TwilioAccountSID: get("TWILIO_ACCOUNT_SID", ""),
		TwilioAuthToken:  get("TWILIO_AUTH_TOKEN", ""),
		TwilioNumber:     get("TWILIO_NUMBER", ""),
		UserMSISDN:       get("USER_MSISDN", ""),
	}
	var missing []string
	if c.AppAPIToken == "" {
		missing = append(missing, "APP_API_TOKEN")
	}
	if c.HashPepper == "" {
		missing = append(missing, "HASH_PEPPER")
	}
	if len(missing) > 0 {
		return c, fmt.Errorf("missing required settings: %s (see .env.example)", strings.Join(missing, ", "))
	}
	return c, nil
}

package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// Deepgram is speech recognition. "multi" follows a speaker who moves
// between Hindi and English mid-sentence, which is how people here talk.
type Deepgram struct {
	Key string
	// BaseURL is replaced in tests.
	BaseURL string
	Model   string
	Client  *http.Client
}

// NewDeepgram returns nil when there is no key, so a caller can test for it.
func NewDeepgram(key string) *Deepgram {
	if strings.TrimSpace(key) == "" {
		return nil
	}
	return &Deepgram{
		Key: key, BaseURL: "https://api.deepgram.com", Model: "nova-3",
		Client: &http.Client{Timeout: 30 * time.Second},
	}
}

// Transcribe implements Transcriber.
func (d *Deepgram) Transcribe(ctx context.Context, audio []byte, contentType string) (string, error) {
	if d == nil {
		return "", ErrNotConfigured
	}
	q := url.Values{"model": {d.Model}, "language": {"multi"}, "smart_format": {"true"}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, d.BaseURL+"/v1/listen?"+q.Encode(), bytes.NewReader(audio))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Token "+d.Key)
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	req.Header.Set("Content-Type", contentType)
	res, err := d.Client.Do(req)
	if err != nil {
		return "", err
	}
	defer func() { _ = res.Body.Close() }()
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return "", err
	}
	if res.StatusCode != http.StatusOK {
		// The body can echo what was said: report the status alone.
		return "", fmt.Errorf("deepgram: status %d", res.StatusCode)
	}
	var out struct {
		Results struct {
			Channels []struct {
				Alternatives []struct {
					Transcript string `json:"transcript"`
				} `json:"alternatives"`
			} `json:"channels"`
		} `json:"results"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return "", err
	}
	if len(out.Results.Channels) == 0 || len(out.Results.Channels[0].Alternatives) == 0 {
		return "", nil
	}
	return strings.TrimSpace(out.Results.Channels[0].Alternatives[0].Transcript), nil
}

package ai

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestNoKeyMeansNotConfigured(t *testing.T) {
	if NewDeepgram(" ") != nil || NewOpenAI("", "", "") != nil {
		t.Fatal("a client was made without a key")
	}
	var d *Deepgram
	if _, err := d.Transcribe(context.Background(), []byte("x"), "audio/wav"); !errors.Is(err, ErrNotConfigured) {
		t.Errorf("Transcribe = %v", err)
	}
	var o *OpenAI
	if _, err := o.Interpret(context.Background(), "x", Known{}); !errors.Is(err, ErrNotConfigured) {
		t.Errorf("Interpret = %v", err)
	}
	if _, err := o.Classify(context.Background(), nil); !errors.Is(err, ErrNotConfigured) {
		t.Errorf("Classify = %v", err)
	}
	if _, _, err := o.Speak(context.Background(), "x", "woman"); !errors.Is(err, ErrNotConfigured) {
		t.Errorf("Speak = %v", err)
	}
}

func TestDeepgramSendsTheAudioAndReadsTheTranscript(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		q := r.URL.Query()
		if r.Header.Get("Authorization") != "Token dg-key" || r.Header.Get("Content-Type") != "audio/m4a" ||
			string(body) != "AUDIO" || q.Get("language") != "multi" || q.Get("model") != "nova-3" {
			t.Errorf("request: %v %v %q", r.Header, q, body)
		}
		_, _ = w.Write([]byte(`{"results":{"channels":[{"alternatives":[{"transcript":" No loan calls. "}]}]}}`))
	}))
	defer srv.Close()
	d := NewDeepgram("dg-key")
	d.BaseURL = srv.URL
	text, err := d.Transcribe(context.Background(), []byte("AUDIO"), "audio/m4a")
	if err != nil || text != "No loan calls." {
		t.Errorf("got %q, %v", text, err)
	}
}

func TestDeepgramSilenceIsEmptyNotAnError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"results":{"channels":[]}}`))
	}))
	defer srv.Close()
	d := NewDeepgram("k")
	d.BaseURL = srv.URL
	if text, err := d.Transcribe(context.Background(), []byte("A"), ""); err != nil || text != "" {
		t.Errorf("got %q, %v", text, err)
	}
}

func TestAVendorErrorNeverCarriesWhatWasSent(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(`{"error":"could not read: my OTP is 482913"}`))
	}))
	defer srv.Close()
	d := NewDeepgram("k")
	d.BaseURL = srv.URL
	_, err := d.Transcribe(context.Background(), []byte("A"), "")
	if err == nil || strings.Contains(err.Error(), "482913") {
		t.Errorf("deepgram error = %v", err)
	}
	o := NewOpenAI("k", "", "")
	o.BaseURL = srv.URL
	_, err = o.Interpret(context.Background(), "my OTP is 482913", Known{})
	if err == nil || strings.Contains(err.Error(), "482913") {
		t.Errorf("openai error = %v", err)
	}
}

// chat answers a chat-completions request with the given JSON as content.
func chat(t *testing.T, content string, check func(system, user string)) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Model    string `json:"model"`
			Messages []struct {
				Role, Content string
			} `json:"messages"`
			ResponseFormat struct {
				Type string `json:"type"`
			} `json:"response_format"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Error(err)
		}
		if r.URL.Path != "/v1/chat/completions" || r.Header.Get("Authorization") != "Bearer oa-key" ||
			req.ResponseFormat.Type != "json_schema" || len(req.Messages) != 2 {
			t.Errorf("request: %s %+v", r.URL.Path, req)
		}
		if check != nil {
			check(req.Messages[0].Content, req.Messages[1].Content)
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{"message": map[string]string{"content": content}}},
		})
	}))
}

func TestInterpretGivesTheModelNamesButNoNumbers(t *testing.T) {
	srv := chat(t, `{"refusal":"","reason":"","actions":[{"kind":"set_priority","categories":[],"person":"Amma","group":"","do":"","text":"","priority":true,"minutes":0,"days":0,"section":"","sentence":"Amma will always ring."}]}`,
		func(_, user string) {
			if !strings.Contains(user, "Amma, Priya") || !strings.Contains(user, "always put Amma through") {
				t.Errorf("user message = %q", user)
			}
		})
	defer srv.Close()
	o := NewOpenAI("oa-key", "", "")
	o.BaseURL = srv.URL
	p, err := o.Interpret(context.Background(), "always put Amma through", Known{UserName: "Rohan", People: []string{"Amma", "Priya"}})
	if err != nil || len(p.Actions) != 1 || p.Actions[0].Kind != SetPriority || !p.Actions[0].Priority {
		t.Errorf("proposal = %+v, %v", p, err)
	}
}

func TestTheTierComesFromTheSignalsNotTheModelsSayso(t *testing.T) {
	cases := []struct{ content, want string }{
		{`{"tier":"likely","signals":[]}`, ""},
		{`{"tier":"","signals":["credential"]}`, "suspicious"},
		{`{"tier":"suspicious","signals":["authority","threat"]}`, "likely"},
		{`{"tier":"likely","signals":["money","money"]}`, "suspicious"},
	}
	for _, c := range cases {
		srv := chat(t, c.content, func(_, user string) {
			if !strings.Contains(user, "Caller: give me the OTP") || !strings.Contains(user, "Assistant: hello") {
				t.Errorf("transcript = %q", user)
			}
		})
		o := NewOpenAI("oa-key", "", "")
		o.BaseURL = srv.URL
		v, err := o.Classify(context.Background(), []Line{{"agent", "hello"}, {"caller", "give me the OTP"}})
		srv.Close()
		if err != nil || v.Tier != c.want {
			t.Errorf("%s -> %q, %v; want %q", c.content, v.Tier, err, c.want)
		}
	}
}

func TestSpeakPicksTheVoiceAndReturnsAudio(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req map[string]string
		_ = json.NewDecoder(r.Body).Decode(&req)
		if r.URL.Path != "/v1/audio/speech" || req["voice"] != "cedar" || req["input"] != "Hello" || req["response_format"] != "mp3" {
			t.Errorf("request: %s %v", r.URL.Path, req)
		}
		_, _ = w.Write([]byte("MP3"))
	}))
	defer srv.Close()
	o := NewOpenAI("oa-key", "", "")
	o.BaseURL = srv.URL
	audio, kind, err := o.Speak(context.Background(), "Hello", "man")
	if err != nil || string(audio) != "MP3" || kind != "audio/mpeg" {
		t.Errorf("got %q %q %v", audio, kind, err)
	}
}

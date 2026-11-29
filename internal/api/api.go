// Package api is the HTTP surface of the backend.
//
// Two audiences, two secrets:
//   - /v1/*       the phone app, with "Authorization: Bearer <APP_API_TOKEN>"
//   - /internal/* the voice agent, with "X-Agent-Token: <AGENT_API_TOKEN>"
//
// The voice agent runs the conversation but decides nothing: it asks
// /internal/.../decide what to do, and the rules engine answers (I1).
package api

import (
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/neeveshjain/CallSaathi/internal/httpx"
	"github.com/neeveshjain/CallSaathi/internal/store"
)

// API serves the app and the agent from one store.
type API struct {
	Store      *store.Store
	Log        *slog.Logger
	AppToken   string
	AgentToken string
	// Now is the clock; tests replace it.
	Now func() time.Time
}

// Mount adds every route to the mux.
func (a *API) Mount(mux *http.ServeMux) {
	app := a.requireApp
	mux.HandleFunc("GET /v1/home", app(a.home))
	mux.HandleFunc("GET /v1/calls", app(a.calls))
	mux.HandleFunc("GET /v1/calls/{id}", app(a.call))
	mux.HandleFunc("DELETE /v1/calls/{id}", app(a.deleteCall))
	mux.HandleFunc("POST /v1/calls/{id}/correction", app(a.correct))
	mux.HandleFunc("POST /v1/calls/{id}/block", app(a.blockCaller))
	mux.HandleFunc("POST /v1/calls/{id}/genuine", app(a.markGenuine))
	mux.HandleFunc("POST /v1/calls/{id}/unblock", app(a.unblockCaller))
	mux.HandleFunc("GET /v1/rules", app(a.rules))
	mux.HandleFunc("PATCH /v1/rules/{id}", app(a.patchRule))
	mux.HandleFunc("DELETE /v1/rules/{id}", app(a.deleteRule))
	mux.HandleFunc("GET /v1/forwarding/check", app(a.forwardingCheck))

	agent := a.requireAgent
	mux.HandleFunc("POST /internal/calls", agent(a.startCall))
	mux.HandleFunc("POST /internal/calls/{id}/turns", agent(a.addTurn))
	mux.HandleFunc("POST /internal/calls/{id}/decide", agent(a.decide))
	mux.HandleFunc("POST /internal/calls/{id}/finish", agent(a.finishCall))
}

func (a *API) now() time.Time {
	if a.Now != nil {
		return a.Now()
	}
	return time.Now()
}

func same(got, want string) bool {
	return want != "" && subtle.ConstantTimeCompare([]byte(got), []byte(want)) == 1
}

func (a *API) requireApp(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !same(token, a.AppToken) {
			httpx.Error(w, http.StatusUnauthorized, "unauthorized")
			return
		}
		next(w, r)
	}
}

func (a *API) requireAgent(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !same(r.Header.Get("X-Agent-Token"), a.AgentToken) {
			httpx.Error(w, http.StatusUnauthorized, "unauthorized")
			return
		}
		next(w, r)
	}
}

// fail maps a store error to a response. The cause is logged by code
// only: errors here can quote stored content.
func (a *API) fail(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, store.ErrNotFound) {
		httpx.Error(w, http.StatusNotFound, "not_found")
		return
	}
	if a.Log != nil {
		a.Log.Error("request failed", "route", r.Pattern)
	}
	httpx.Error(w, http.StatusInternalServerError, "internal")
}

func decode(w http.ResponseWriter, r *http.Request, into any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	if err := json.NewDecoder(r.Body).Decode(into); err != nil {
		httpx.Error(w, http.StatusBadRequest, "bad_request")
		return false
	}
	return true
}

func iso(t time.Time) string { return t.UTC().Format(time.RFC3339) }

func isoPtr(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := iso(*t)
	return &s
}

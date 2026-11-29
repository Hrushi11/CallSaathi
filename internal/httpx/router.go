// Package httpx holds the HTTP surface shared by every part of the
// backend: the router and the health endpoint.
package httpx

import (
	"encoding/json"
	"log/slog"
	"net/http"
)

// Deps is what the router needs. Later parts add the store and the API.
type Deps struct {
	Log *slog.Logger
	// Mount lets other packages add their routes to the same mux.
	Mount []func(mux *http.ServeMux)
}

// NewRouter returns the handler for the whole binary.
func NewRouter(d Deps) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		JSON(w, http.StatusOK, map[string]string{"service": "saathi", "status": "ok"})
	})
	for _, mount := range d.Mount {
		mount(mux)
	}
	return mux
}

// JSON writes v as a JSON response.
func JSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// Error writes a JSON error with a stable machine-readable code.
func Error(w http.ResponseWriter, status int, code string) {
	JSON(w, status, map[string]string{"error": code})
}

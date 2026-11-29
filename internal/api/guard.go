package api

import (
	"context"
	"sync"
	"time"

	"github.com/neeveshjain/CallSaathi/internal/ai"
	"github.com/neeveshjain/CallSaathi/internal/policy"
	"github.com/neeveshjain/CallSaathi/internal/store"
)

// The scam check runs beside the conversation: each thing the caller says
// is judged by a second model that the caller is not talking to, so
// talking the voice model round does not talk the check round (SCM-1).

const (
	guardTimeout = 8 * time.Second
	// How long a decision waits for a check still running.
	guardWait = 3 * time.Second
)

type guardState struct {
	mu      sync.Mutex
	running map[string]*sync.WaitGroup
	// down marks calls whose last check failed: nobody is then connected
	// on that call but a priority contact (ADR-005).
	down map[string]bool
}

func (g *guardState) start(callID string) *sync.WaitGroup {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.running == nil {
		g.running, g.down = map[string]*sync.WaitGroup{}, map[string]bool{}
	}
	wg := g.running[callID]
	if wg == nil {
		wg = &sync.WaitGroup{}
		g.running[callID] = wg
	}
	wg.Add(1)
	return wg
}

func (g *guardState) setDown(callID string, down bool) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.down != nil {
		g.down[callID] = down
	}
}

func (g *guardState) isDown(callID string) bool {
	g.mu.Lock()
	defer g.mu.Unlock()
	return g.down[callID]
}

// wait gives checks still running for a call a moment to finish.
func (g *guardState) wait(callID string, limit time.Duration) {
	g.mu.Lock()
	wg := g.running[callID]
	g.mu.Unlock()
	if wg == nil {
		return
	}
	done := make(chan struct{})
	go func() {
		wg.Wait()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(limit):
	}
}

func (g *guardState) forget(callID string) {
	g.mu.Lock()
	defer g.mu.Unlock()
	delete(g.running, callID)
	delete(g.down, callID)
}

// checkCall judges the call so far and stores the verdict against the
// caller's latest turn. It runs in the background of addTurn.
func (a *API) checkCall(callID string) {
	wg := a.guard.start(callID)
	go func() {
		defer wg.Done()
		ctx, cancel := context.WithTimeout(context.Background(), guardTimeout)
		defer cancel()
		d, err := a.Store.Call(ctx, callID)
		if err != nil || len(d.Turns) == 0 {
			return
		}
		lines := make([]ai.Line, 0, len(d.Turns))
		for _, t := range d.Turns {
			lines = append(lines, ai.Line{Speaker: t.Speaker, Text: t.Text})
		}
		verdict, err := a.Guard.Classify(ctx, lines)
		if err != nil {
			a.guard.setDown(callID, true)
			if a.Log != nil {
				a.Log.Error("scam check failed", "call_id", callID)
			}
			return
		}
		a.guard.setDown(callID, false)
		_ = a.Store.AddVerdict(ctx, callID, store.Verdict{
			TurnIndex: d.Turns[len(d.Turns)-1].Index, Tier: policy.ScamTier(verdict.Tier),
			Signals: verdict.Signals, ModelVersion: a.Guard.Version(),
		})
	}()
}

func tierRank(t policy.ScamTier) int {
	switch t {
	case policy.LikelyScam:
		return 2
	case policy.Suspicious:
		return 1
	}
	return 0
}

// worstVerdict is the running verdict for a call: once a call has looked
// like a scam it does not stop looking like one because the caller
// changed the subject.
func worstVerdict(verdicts []store.Verdict) (policy.ScamTier, int) {
	tier, signals := policy.NoScam, 0
	for _, v := range verdicts {
		if tierRank(v.Tier) > tierRank(tier) {
			tier = v.Tier
		}
		if len(v.Signals) > signals {
			signals = len(v.Signals)
		}
	}
	return tier, signals
}

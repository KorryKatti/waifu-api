package httpapi

import (
	"fmt"
	"sync"
	"time"
)

// RateLimiter is a simple in-memory per-user, per-action rate limiter.
//
// It keeps a sliding window of timestamps for each (user, action) pair and
// rejects requests that would exceed the configured limit within the window.
// It is intentionally naive: it survives only as long as the process runs and
// is not shared across multiple service instances.
//
// The zero value is ready to use, but NewRateLimiter is the preferred
// constructor.
type RateLimiter struct {
	mu   sync.Mutex
	// key is fmt.Sprintf("%d:%s", userID, action)
	// value is a slice of timestamps (oldest first), trimmed on every check.
	records map[string][]time.Time
}

// NewRateLimiter returns a rate limiter ready for use.
func NewRateLimiter() *RateLimiter {
	return &RateLimiter{
		records: make(map[string][]time.Time),
	}
}

// key builds the map key for a user/action pair.
func key(userID int64, action string) string {
	return fmt.Sprintf("%d:%s", userID, action)
}

// Allow reports whether the user may perform the action right now.
//
// limit is the maximum number of actions allowed within window.
// window is the sliding time window.
//
// On success the current timestamp is recorded. On failure nothing is recorded.
func (rl *RateLimiter) Allow(userID int64, action string, limit int, window time.Duration) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	k := key(userID, action)
	now := time.Now()
	cutoff := now.Add(-window)

	// Keep only timestamps inside the window.
	recs := rl.records[k]
	valid := recs[:0]
	for _, t := range recs {
		if t.After(cutoff) {
			valid = append(valid, t)
		}
	}

	if len(valid) >= limit {
		// Store the trimmed slice anyway so the map doesn't grow forever
		// with stale entries for inactive users.
		rl.records[k] = valid
		return false
	}

	valid = append(valid, now)
	rl.records[k] = valid
	return true
}

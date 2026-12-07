package capture

import (
	"strings"
	"sync"
	"time"
)

// LinkNotice is a tray-level transition. Offline is emitted once, after the
// device has stayed disconnected for the configured threshold. Online is
// emitted when that device connects again.
type LinkNotice struct {
	Name string
	Kind string // offline | online
	At   time.Time
}

// LinkWatch remembers which analyzers were up so a cold start (listener
// waiting, never connected) does not look like a failure.
type LinkWatch struct {
	mu        sync.Mutex
	seenUp    map[string]bool
	downSince map[string]time.Time
	alerted   map[string]bool
}

func (w *LinkWatch) Observe(devs []DeviceStatus, now time.Time, after time.Duration) []LinkNotice {
	if after <= 0 {
		after = 10 * time.Minute
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.seenUp == nil {
		w.seenUp = map[string]bool{}
		w.downSince = map[string]time.Time{}
		w.alerted = map[string]bool{}
	}
	var out []LinkNotice
	for _, d := range devs {
		name := d.Name
		if name == "" {
			name = d.Device
		}
		if name == "" {
			continue
		}
		st := strings.ToLower(d.Status)
		switch st {
		case "disabled", "paused", "stopped":
			delete(w.downSince, name)
			delete(w.alerted, name)
			continue
		}
		if st == "connected" || strings.EqualFold(d.Link, "connected") {
			if w.alerted[name] {
				out = append(out, LinkNotice{Name: name, Kind: "online", At: now})
			}
			w.seenUp[name] = true
			delete(w.downSince, name)
			delete(w.alerted, name)
			continue
		}
		if !w.seenUp[name] {
			continue
		}
		since, ok := w.downSince[name]
		if !ok {
			since = now
			if t, err := time.Parse(time.RFC3339Nano, d.DisconnectedAt); err == nil {
				since = t
			}
			w.downSince[name] = since
		}
		if !w.alerted[name] && !now.Before(since.Add(after)) {
			w.alerted[name] = true
			out = append(out, LinkNotice{Name: name, Kind: "offline", At: since})
		}
	}
	return out
}

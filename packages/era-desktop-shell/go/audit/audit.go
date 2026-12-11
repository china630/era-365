// Package audit is a local event journal with repeat grouping.
package audit

import "time"

// Event is one local diagnostic row.
type Event struct {
	At      time.Time
	Level   string
	Code    string
	Message string
}

// Grouped collapses consecutive events that share code and message.
type Grouped struct {
	Event
	Count int
}

// GroupRepeats folds consecutive duplicates into Count.
func GroupRepeats(events []Event) []Grouped {
	out := make([]Grouped, 0, len(events))
	for _, ev := range events {
		n := len(out)
		if n > 0 && out[n-1].Code == ev.Code && out[n-1].Message == ev.Message && out[n-1].Level == ev.Level {
			out[n-1].Count++
			out[n-1].At = ev.At
			continue
		}
		out = append(out, Grouped{Event: ev, Count: 1})
	}
	return out
}

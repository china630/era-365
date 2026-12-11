package audit

import (
	"testing"
	"time"
)

func TestGroupRepeats(t *testing.T) {
	t0 := time.Date(2026, 12, 11, 8, 0, 0, 0, time.UTC)
	ev := []Event{
		{At: t0, Level: "info", Code: "print.queued", Message: "queued"},
		{At: t0.Add(time.Second), Level: "info", Code: "print.queued", Message: "queued"},
		{At: t0.Add(2 * time.Second), Level: "error", Code: "print.error", Message: "offline"},
	}
	g := GroupRepeats(ev)
	if len(g) != 2 {
		t.Fatalf("len %d", len(g))
	}
	if g[0].Count != 2 {
		t.Fatalf("count %d", g[0].Count)
	}
	if g[1].Code != "print.error" {
		t.Fatalf("code %s", g[1].Code)
	}
}

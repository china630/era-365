package eraapi

import "testing"

func TestSplitBoardDateArg(t *testing.T) {
	from, to := SplitBoardDateArg("2026-12-11")
	if from != "2026-12-11" || to != "" {
		t.Fatalf("single day: %q %q", from, to)
	}
	from, to = SplitBoardDateArg("2026-12-11/2026-12-12")
	if from != "2026-12-11" || to != "2026-12-12" {
		t.Fatalf("range: %q %q", from, to)
	}
}

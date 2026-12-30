package app

import "testing"

func TestNormalizeStaffDisplayNameFallsBackToRole(t *testing.T) {
	if got := normalizeStaffDisplayName("", "FB_KITCHEN"); got != "FB_KITCHEN" {
		t.Fatalf("got %q", got)
	}
	if got := normalizeStaffDisplayName("  ", ""); got != "Staff" {
		t.Fatalf("got %q", got)
	}
}
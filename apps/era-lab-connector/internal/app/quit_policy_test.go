package app

import "testing"

func TestShouldHideToTray(t *testing.T) {
	cases := []struct {
		name     string
		quitting bool
		wantHide bool
	}{
		{name: "normal_close_hides", quitting: false, wantHide: true},
		{name: "confirmed_quit_allows_close", quitting: true, wantHide: false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := ShouldHideToTray(tc.quitting); got != tc.wantHide {
				t.Fatalf("ShouldHideToTray(%v)=%v want %v", tc.quitting, got, tc.wantHide)
			}
		})
	}
}

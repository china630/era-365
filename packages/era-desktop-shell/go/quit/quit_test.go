package quit

import "testing"

func TestShouldHideToTray(t *testing.T) {
	cases := []struct {
		name          string
		quitting      bool
		authenticated bool
		want          bool
	}{
		{"login_screen_no_hide", false, false, false},
		{"working_session_hides", false, true, true},
		{"confirmed_quit_allows_close", true, true, false},
		{"confirmed_quit_from_login", true, false, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := ShouldHideToTray(tc.quitting, tc.authenticated); got != tc.want {
				t.Fatalf("got %v want %v", got, tc.want)
			}
		})
	}
}

func TestDecideWindowCloseKiosk(t *testing.T) {
	got := DecideWindowClose(CloseInput{Authenticated: true, Kiosk: true})
	if got != ActionRequireManagerPIN {
		t.Fatalf("kiosk close = %s", got)
	}
	got = DecideWindowClose(CloseInput{Authenticated: true, Kiosk: true, ManagerUnlocked: true})
	if got != ActionHideTray {
		t.Fatalf("unlocked kiosk = %s", got)
	}
	got = DecideWindowClose(CloseInput{Authenticated: false})
	if got != ActionConfirmQuit {
		t.Fatalf("login = %s", got)
	}
}

func TestRestartDoesNotHide(t *testing.T) {
	var f Flag
	if !RestartMarksQuitting(&f, true) {
		t.Fatal("restart must not hide to tray")
	}
	if ShouldHideToTray(f.IsQuitting(), true) {
		t.Fatal("quitting flag was not set")
	}
}

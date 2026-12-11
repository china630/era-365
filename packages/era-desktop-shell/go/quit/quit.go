// Package quit is the shared window-close policy for ERA desktop apps.
// Copied from era-lab-connector quit_policy and extended with kiosk mode.
package quit

import "sync/atomic"

// ShouldHideToTray reports whether WindowClosing must hide to the tray
// instead of leaving the process. Login screen never hides.
func ShouldHideToTray(quitting, authenticated bool) bool {
	if quitting {
		return false
	}
	if !authenticated {
		return false
	}
	return true
}

// Action is what WindowClosing must do.
type Action string

const (
	ActionAllowExit         Action = "allow_exit"
	ActionHideTray          Action = "hide_tray"
	ActionConfirmQuit       Action = "confirm_quit"
	ActionRequireManagerPIN Action = "require_manager_pin"
)

// CloseInput is the snapshot WindowClosing reads.
type CloseInput struct {
	Quitting        bool
	Authenticated   bool
	Kiosk           bool
	ManagerUnlocked bool
}

// DecideWindowClose applies ShouldHideToTray plus waiter-kiosk rules.
// Kiosk close and hide both require a manager PIN unlock.
func DecideWindowClose(in CloseInput) Action {
	if in.Quitting {
		return ActionAllowExit
	}
	if in.Kiosk && !in.ManagerUnlocked {
		return ActionRequireManagerPIN
	}
	if ShouldHideToTray(false, in.Authenticated) {
		return ActionHideTray
	}
	return ActionConfirmQuit
}

// Flag is the atomic quitting bit set before app.Quit and RestartApp.
type Flag struct {
	v atomic.Bool
}

func (f *Flag) BeginQuit() { f.v.Store(true) }

func (f *Flag) IsQuitting() bool { return f.v.Load() }

// RestartMarksQuitting is the invariant RestartApp must keep: the flag is set
// before quit, so the window is not hidden to the tray.
func RestartMarksQuitting(f *Flag, authenticated bool) bool {
	f.BeginQuit()
	return !ShouldHideToTray(f.IsQuitting(), authenticated)
}

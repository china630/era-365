package app

// ShouldHideToTray reports whether WindowClosing must Hide+Cancel (tray)
// instead of allowing a real process exit.
func ShouldHideToTray(quitting bool) bool {
	return !quitting
}

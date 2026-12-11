// Package autostart is the login-start hook. Windows writes a Run key.
// Other systems report that autostart is not available.
package autostart

import "errors"

// ErrUnsupported is returned where the OS has no ERA autostart hook.
var ErrUnsupported = errors.New("autostart is not supported on this OS")

// Enable registers exe to start at login.
func Enable(appName, exePath string) error {
	return enable(appName, exePath)
}

// Disable removes the login registration.
func Disable(appName string) error {
	return disable(appName)
}

package autostart

import (
	"errors"
	"runtime"
	"testing"
)

func TestNonWindowsUnsupported(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("registry test is not run from the cloud Linux agent")
	}
	err := Enable("ERA F&B", `C:\era\era-fnb-desktop.exe`)
	if !errors.Is(err, ErrUnsupported) {
		t.Fatalf("got %v", err)
	}
}

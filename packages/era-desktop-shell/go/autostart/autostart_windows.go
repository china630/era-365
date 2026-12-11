//go:build windows

package autostart

import (
	"fmt"

	"golang.org/x/sys/windows/registry"
)

func enable(appName, exePath string) error {
	if appName == "" || exePath == "" {
		return fmt.Errorf("app name and exe path are required")
	}
	k, _, err := registry.CreateKey(registry.CURRENT_USER, `Software\Microsoft\Windows\CurrentVersion\Run`, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer k.Close()
	return k.SetStringValue(appName, exePath)
}

func disable(appName string) error {
	k, err := registry.OpenKey(registry.CURRENT_USER, `Software\Microsoft\Windows\CurrentVersion\Run`, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer k.Close()
	return k.DeleteValue(appName)
}

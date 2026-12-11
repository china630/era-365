//go:build !windows

package autostart

func enable(appName, exePath string) error {
	_, _ = appName, exePath
	return ErrUnsupported
}

func disable(appName string) error {
	_ = appName
	return ErrUnsupported
}

// Package paths resolves portable vs per-user directories for an ERA desktop app.
package paths

import (
	"os"
	"path/filepath"
)

// Layout is the on-disk tree next to a portable exe, or under the user config dir.
type Layout struct {
	Portable bool
	Root     string
	Data     string
	Logs     string
	Archive  string
	Settings string
	DBPath   string
	KeyPath  string
}

// Resolve picks the portable tree when portable.flag sits beside the executable.
// Otherwise files live under UserConfigDir/appFolder. appFolder is a product
// folder name such as "ERADesktop", never a customer name.
func Resolve(exeDir, appFolder string) (Layout, error) {
	if appFolder == "" {
		appFolder = "ERADesktop"
	}
	portable := false
	if exeDir != "" {
		if _, err := os.Stat(filepath.Join(exeDir, "portable.flag")); err == nil {
			portable = true
		}
	}
	var root string
	if portable {
		root = exeDir
	} else {
		base, err := os.UserConfigDir()
		if err != nil {
			return Layout{}, err
		}
		root = filepath.Join(base, appFolder)
	}
	l := Layout{
		Portable: portable,
		Root:     root,
		Data:     filepath.Join(root, "data"),
		Logs:     filepath.Join(root, "logs"),
		Archive:  filepath.Join(root, "archive"),
		Settings: filepath.Join(root, "settings.yaml"),
		DBPath:   filepath.Join(root, "data", "desktop.db"),
		KeyPath:  filepath.Join(root, "data", "db.key"),
	}
	for _, d := range []string{l.Data, l.Logs, l.Archive} {
		if err := os.MkdirAll(d, 0o700); err != nil {
			return Layout{}, err
		}
	}
	return l, nil
}

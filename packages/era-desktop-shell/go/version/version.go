// Package version checks that the four release sources name one version.
package version

import (
	"fmt"
	"strings"
)

// Sources is the set verify-exe and the Go test both read.
type Sources struct {
	Go             string
	ConfigYML      string
	ProductVersion string
	FileVersion    string
	Tray           string
}

// Check fails when any source disagrees.
func Check(s Sources) error {
	want := strings.TrimSpace(s.Go)
	if want == "" {
		return fmt.Errorf("empty go version")
	}
	fields := []struct {
		name string
		val  string
	}{
		{"config.yml", s.ConfigYML},
		{"ProductVersion", s.ProductVersion},
		{"FileVersion", s.FileVersion},
		{"tray", s.Tray},
	}
	for _, f := range fields {
		if strings.TrimSpace(f.val) != want {
			return fmt.Errorf("%s=%q want %q", f.name, f.val, want)
		}
	}
	return nil
}

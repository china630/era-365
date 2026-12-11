// Package archive deletes files older than the retention window.
package archive

import (
	"os"
	"path/filepath"
	"time"
)

// PurgeOlderThan removes regular files under dir whose modtime is before now-days.
// days < 1 keeps everything. Returns the number of removed files.
func PurgeOlderThan(dir string, days int, now time.Time) (int, error) {
	if days < 1 {
		return 0, nil
	}
	cutoff := now.AddDate(0, 0, -days)
	n := 0
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return 0, nil
		}
		return 0, err
	}
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		info, err := e.Info()
		if err != nil {
			return n, err
		}
		if info.ModTime().Before(cutoff) {
			if err := os.Remove(filepath.Join(dir, e.Name())); err != nil {
				return n, err
			}
			n++
		}
	}
	return n, nil
}

package logx

import (
	"os"
	"path/filepath"
	"sync"
)

// Rotator appends diagnostics and rolls the file when it passes maxBytes.
type Rotator struct {
	mu       sync.Mutex
	path     string
	maxBytes int64
	f        *os.File
}

// OpenRotating creates or appends path. maxBytes < 1 uses 1 MiB.
func OpenRotating(path string, maxBytes int64) (*Rotator, error) {
	if maxBytes < 1 {
		maxBytes = 1 << 20
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, err
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return nil, err
	}
	return &Rotator{path: path, maxBytes: maxBytes, f: f}, nil
}

// Write appends p and rotates to path.1 when the size limit is crossed.
func (r *Rotator) Write(p []byte) (int, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	info, err := r.f.Stat()
	if err != nil {
		return 0, err
	}
	if info.Size()+int64(len(p)) > r.maxBytes {
		if err := r.rotate(); err != nil {
			return 0, err
		}
	}
	return r.f.Write(p)
}

func (r *Rotator) rotate() error {
	if err := r.f.Close(); err != nil {
		return err
	}
	rolled := r.path + ".1"
	_ = os.Remove(rolled)
	if err := os.Rename(r.path, rolled); err != nil {
		return err
	}
	f, err := os.OpenFile(r.path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	r.f = f
	return nil
}

// Close closes the file.
func (r *Rotator) Close() error {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.f.Close()
}

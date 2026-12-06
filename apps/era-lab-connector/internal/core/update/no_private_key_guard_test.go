package update_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRepoHasNoPrivateKeyPEM(t *testing.T) {
	root := filepath.Join("..", "..", "..", "..", "..")
	var hits []string
	_ = filepath.Walk(root, func(path string, info os.FileInfo, err error) error {
		if err != nil || info == nil {
			return nil
		}
		name := info.Name()
		if info.IsDir() {
			switch name {
			case "node_modules", ".git", "dist", "bin", "data", "test-results", "playwright-report", ".next":
				return filepath.SkipDir
			}
			return nil
		}
		lower := strings.ToLower(path)
		if !strings.HasSuffix(lower, ".pem") && !strings.HasSuffix(lower, ".pem.example") {
			return nil
		}
		b, err := os.ReadFile(path)
		if err != nil {
			return nil
		}
		if strings.Contains(string(b), "BEGIN PRIVATE KEY") || strings.Contains(string(b), "BEGIN OPENSSH PRIVATE KEY") {
			rel, _ := filepath.Rel(root, path)
			hits = append(hits, filepath.ToSlash(rel))
		}
		return nil
	})
	if len(hits) > 0 {
		t.Fatalf("private key PEM must not be in repo: %s", strings.Join(hits, ", "))
	}
}

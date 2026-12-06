package app

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

func TestAuditEventsHaveI18nKeys(t *testing.T) {
	root := filepath.Join("..", "..")
	goSrc := filepath.Join(root, "internal")
	re := regexp.MustCompile(`auditEvent\("([a-z0-9_]+)"`)
	seen := map[string]bool{}
	_ = filepath.Walk(goSrc, func(path string, info os.FileInfo, err error) error {
		if err != nil || info.IsDir() || !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
			return err
		}
		b, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		for _, m := range re.FindAllStringSubmatch(string(b), -1) {
			seen[m[1]] = true
		}
		return nil
	})
	locales := []string{"az", "en", "ru"}
	for action := range seen {
		key := `"audit.event.` + action + `":`
		for _, loc := range locales {
			p := filepath.Join(root, "frontend", "src", "i18n", loc+".ts")
			b, err := os.ReadFile(p)
			if err != nil {
				t.Fatal(err)
			}
			if !strings.Contains(string(b), key) {
				t.Fatalf("missing %s in %s for audit action %s", key, loc, action)
			}
		}
	}
}

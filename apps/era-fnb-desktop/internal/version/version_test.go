package version

import (
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	shellver "era/desktop-shell/version"
)

func TestFourSources(t *testing.T) {
	_, file, _, ok := runtime.Caller(0)
	if !ok {
		t.Fatal("caller")
	}
	root := filepath.Clean(filepath.Join(filepath.Dir(file), "..", ".."))
	cfg, err := os.ReadFile(filepath.Join(root, "build", "config.yml"))
	if err != nil {
		t.Fatal(err)
	}
	infoRaw, err := os.ReadFile(filepath.Join(root, "build", "windows", "info.json"))
	if err != nil {
		t.Fatal(err)
	}
	var info struct {
		Fixed struct {
			FileVersion string `json:"file_version"`
		} `json:"fixed"`
		Info map[string]struct {
			ProductVersion string `json:"ProductVersion"`
		} `json:"info"`
	}
	if err := json.Unmarshal(infoRaw, &info); err != nil {
		t.Fatal(err)
	}
	product := ""
	for _, block := range info.Info {
		product = block.ProductVersion
	}
	configVersion := ""
	for _, line := range strings.Split(string(cfg), "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "version:") {
			configVersion = strings.Trim(strings.TrimPrefix(line, "version:"), ` "`)
		}
	}
	tray := strings.TrimPrefix(TrayTooltip(), "ERA F&B ")
	if err := shellver.Check(shellver.Sources{
		Go:             Version(),
		ConfigYML:      configVersion,
		ProductVersion: product,
		FileVersion:    info.Fixed.FileVersion,
		Tray:           tray,
	}); err != nil {
		t.Fatal(err)
	}
}

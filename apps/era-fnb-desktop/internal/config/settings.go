// Package config is the portable settings.yaml next to the exe.
package config

import (
	"errors"
	"net/url"
	"os"
	"strings"

	"gopkg.in/yaml.v3"
)

// DefaultControlPlaneURL is the platform orchestrator, not a customer site.
const DefaultControlPlaneURL = "https://api.era-365.online"

// Settings is the local file. Server URL is ignored unless TechnicalMode is on.
type Settings struct {
	Language        string `yaml:"language"`
	TechnicalMode   bool   `yaml:"technicalMode"`
	ControlPlaneURL string `yaml:"controlPlaneUrl,omitempty"`
	ServerURL       string `yaml:"serverUrl,omitempty"`
	Sound           bool   `yaml:"sound"`
	Scale           int    `yaml:"scale"`
	Autostart       bool   `yaml:"autostart"`
}

// Default returns az, sound on, scale 100.
func Default() Settings {
	return Settings{Language: "az", Sound: true, Scale: 100, ControlPlaneURL: DefaultControlPlaneURL}
}

// Load reads path or returns Default when the file is missing.
func Load(path string) (Settings, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return Default(), nil
		}
		return Settings{}, err
	}
	s := Default()
	if err := yaml.Unmarshal(b, &s); err != nil {
		return Settings{}, err
	}
	s.Language = normalizeLang(s.Language)
	if s.Scale != 100 && s.Scale != 125 && s.Scale != 150 {
		s.Scale = 100
	}
	if strings.TrimSpace(s.ControlPlaneURL) == "" {
		s.ControlPlaneURL = DefaultControlPlaneURL
	}
	return s, nil
}

// Save writes the file.
func Save(path string, s Settings) error {
	s.Language = normalizeLang(s.Language)
	b, err := yaml.Marshal(s)
	if err != nil {
		return err
	}
	return os.WriteFile(path, b, 0o600)
}

func normalizeLang(lang string) string {
	switch strings.ToLower(strings.TrimSpace(lang)) {
	case "ru", "en":
		return strings.ToLower(strings.TrimSpace(lang))
	default:
		return "az"
	}
}

// ValidateURL accepts absolute http(s) URLs only.
func ValidateURL(raw string) error {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" || (u.Scheme != "https" && u.Scheme != "http") {
		return errors.New("invalid_url")
	}
	return nil
}

package config

import (
	"path/filepath"
	"testing"
)

func TestLanguageSurvivesReload(t *testing.T) {
	path := filepath.Join(t.TempDir(), "settings.yaml")
	s := Default()
	s.Language = "ru"
	s.TechnicalMode = true
	s.ServerURL = "https://pos.example.test"
	if err := Save(path, s); err != nil {
		t.Fatal(err)
	}
	got, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if got.Language != "ru" || !got.TechnicalMode || got.ServerURL != "https://pos.example.test" {
		t.Fatalf("%+v", got)
	}
}

func TestManualURLValidation(t *testing.T) {
	if err := ValidateURL("not a url"); err == nil {
		t.Fatal("expected invalid")
	}
	if err := ValidateURL("https://pos.example.test"); err != nil {
		t.Fatal(err)
	}
}

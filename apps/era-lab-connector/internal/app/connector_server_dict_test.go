package app

import (
	"encoding/json"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/configcache"
)

func TestCodeMapFromClinicConfigCache(t *testing.T) {
	dir := t.TempDir()
	raw := []byte(`{
		"devices": [{
			"id": "dev-bs",
			"name": "Mindray BS-240Pro",
			"codeMap": [{
				"deviceCode": "GLU",
				"analyteCode": "GLU",
				"unitFactor": 1
			}]
		}]
	}`)
	if err := configcache.Save(dir, configcache.Snapshot{ETag: "e", ConfigVersion: "cv", Raw: json.RawMessage(raw)}); err != nil {
		t.Fatal(err)
	}
	rows := codeMapEntriesFromCache(dir, "dev-bs", "mindray")
	if len(rows) != 1 || rows[0].DeviceCode != "GLU" || rows[0].AnalyteCode != "GLU" {
		t.Fatalf("rows %#v from %s", rows, filepath.Join(dir, configcache.FileName))
	}
	if got := codeMapEntriesFromCache(dir, "missing", "mindray"); got != nil {
		t.Fatalf("unknown device %#v", got)
	}
}

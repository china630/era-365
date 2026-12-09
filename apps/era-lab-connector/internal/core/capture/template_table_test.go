package capture

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/codemap"
	"era/lab-connector/internal/core/labmap"
)

func testTemplateTable(t *testing.T, key, device string) *codemap.Table {
	t.Helper()
	root := filepath.Join("..", "..", "..", "..", "..", "era-clinic", "prisma", "seed-data", "lis-code-map-templates", key+".json")
	b, err := os.ReadFile(root)
	if err != nil {
		t.Fatalf("template %s: %v", key, err)
	}
	var body struct {
		Entries []codemap.Entry `json:"entries"`
	}
	if err := json.Unmarshal(b, &body); err != nil {
		t.Fatal(err)
	}
	return codemap.NewTable(device, body.Entries, labmap.New(""))
}

func mindrayTable(t *testing.T) *codemap.Table {
	return testTemplateTable(t, "mindray.bs-series", "mindray")
}
func finecareTable(t *testing.T) *codemap.Table {
	return testTemplateTable(t, "wondfo.finecare-fs114", "finecare")
}
func mythicTable(t *testing.T) *codemap.Table {
	return testTemplateTable(t, "orphee.mythic18", "mythic")
}

func cbcMindrayTable() *codemap.Table {
	return codemap.NewTable("mindray", []codemap.Entry{
		{DeviceCode: "LYMPH#", AnalyteCode: "LYMPH#"},
		{DeviceCode: "MXD#", AnalyteCode: "MXD#"},
		{DeviceCode: "NEUT#", AnalyteCode: "NEUT#"},
		{DeviceCode: "WBC", AnalyteCode: "WBC"},
		{DeviceCode: "RBC", AnalyteCode: "RBC"},
		{DeviceCode: "HGB", AnalyteCode: "HGB"},
		{DeviceCode: "HCT", AnalyteCode: "HCT"},
		{DeviceCode: "PLT", AnalyteCode: "PLT"},
	}, labmap.New(""))
}

func mindrayFramesTable(t *testing.T) *codemap.Table {
	t.Helper()
	root := filepath.Join("..", "..", "..", "..", "..", "era-clinic", "prisma", "seed-data", "lis-code-map-templates", "mindray.bs-series.json")
	b, err := os.ReadFile(root)
	if err != nil {
		t.Fatal(err)
	}
	var body struct {
		Entries []codemap.Entry `json:"entries"`
	}
	if err := json.Unmarshal(b, &body); err != nil {
		t.Fatal(err)
	}
	// Repo HL7 fixtures also include Mindray BC-series CBC names on the same driver id.
	extra := []codemap.Entry{
		{DeviceCode: "LYMPH#", AnalyteCode: "LYMPH#"},
		{DeviceCode: "MXD#", AnalyteCode: "MXD#"},
		{DeviceCode: "NEUT#", AnalyteCode: "NEUT#"},
		{DeviceCode: "WBC", AnalyteCode: "WBC"},
		{DeviceCode: "RBC", AnalyteCode: "RBC"},
		{DeviceCode: "HGB", AnalyteCode: "HGB"},
		{DeviceCode: "HCT", AnalyteCode: "HCT"},
		{DeviceCode: "PLT", AnalyteCode: "PLT"},
	}
	return codemap.NewTable("mindray", append(body.Entries, extra...), labmap.New(""))
}

func TestMindrayTemplateMapsLipids(t *testing.T) {
	tbl := mindrayTable(t)
	chol, ok := tbl.Lookup("Total Cholesterol", "")
	if !ok || chol.AnalyteCode != "CHOL" || chol.UnitFactor == nil {
		t.Fatalf("CHOL map: %+v ok=%v", chol, ok)
	}
	trig, ok := tbl.Lookup("Triglycerides", "")
	if !ok || trig.AnalyteCode != "TRIG" || trig.UnitFactor == nil {
		t.Fatalf("TRIG map: %+v ok=%v", trig, ok)
	}
}

func TestMythicTemplateMapsPCTToPlateletCrit(t *testing.T) {
	tbl := mythicTable(t)
	pct, ok := tbl.Lookup("PCT", "")
	if !ok || pct.AnalyteCode != "PLT-PCT" {
		t.Fatalf("PCT should map to PLT-PCT, got %+v ok=%v", pct, ok)
	}
	tht, ok := tbl.Lookup("THT", "")
	if !ok || tht.AnalyteCode != "PLT-PCT" {
		t.Fatalf("THT should map to PLT-PCT, got %+v ok=%v", tht, ok)
	}
}

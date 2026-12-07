package codemap_test

import (
	"testing"

	"era/lab-connector/internal/core/codemap"
	"era/lab-connector/internal/core/labmap"
)

func fptr(v float64) *float64 { return &v }

func mythicTable() *codemap.Table {
	return codemap.NewTable("mythic", []codemap.Entry{
		{DeviceCode: "HGB", AnalyteCode: "HGB", UnitFactor: fptr(10)},
		{DeviceCode: "MCHC", AnalyteCode: "MCHC", UnitFactor: fptr(10)},
		{DeviceCode: "WBC", AnalyteCode: "WBC", ServiceCode: "LAB-CBC"},
		{DeviceCode: "PCT", AnalyteCode: "PLT-PCT", ServiceCode: "LAB-CBC"},
		{DeviceCode: "PDW", AnalyteCode: "PDW", ManualOnly: true},
	}, labmap.New(""))
}

func TestMythicHGBUnitFactor(t *testing.T) {
	tbl := mythicTable()
	v, manual := tbl.UnitTransform("HGB", "HGB", "12.8")
	if manual || v != "128" {
		t.Fatalf("HGB 12.8 => %q manual=%v want 128", v, manual)
	}
	v, _ = tbl.UnitTransform("MCHC", "MCHC", "32.8")
	if v != "328" {
		t.Fatalf("MCHC => %q", v)
	}
}

func TestPctResolvesPLTPCT(t *testing.T) {
	tbl := mythicTable()
	an, svc, ok := tbl.Resolve("PCT")
	if !ok || an != "PLT-PCT" || svc != "LAB-CBC" {
		t.Fatalf("PCT => %q/%q ok=%v", an, svc, ok)
	}
}

func TestPDWManualOnly(t *testing.T) {
	tbl := mythicTable()
	_, manual := tbl.UnitTransform("PDW", "PDW", "14.4")
	if !manual {
		t.Fatal("PDW must be manual-only until unit verified")
	}
}

func TestMatchKeysIncludesServiceCode(t *testing.T) {
	tbl := mythicTable()
	keys := tbl.MatchKeys([]string{"WBC", "HGB"})
	if _, ok := keys["LAB-CBC"]; !ok {
		t.Fatalf("keys %v", keys)
	}
	if _, ok := keys["WBC"]; !ok {
		t.Fatal("missing WBC analyte key")
	}
}

func TestUnitFactorFromEntryOverridesBuiltin(t *testing.T) {
	f2 := 2.0
	tbl := codemap.NewTable("mythic", []codemap.Entry{
		{DeviceCode: "HGB", AnalyteCode: "HGB", UnitFactor: &f2},
	}, labmap.New(""))
	v, _ := tbl.UnitTransform("HGB", "HGB", "10")
	if v != "20" {
		t.Fatalf("got %q", v)
	}
}

func TestLookupByName(t *testing.T) {
	tbl := codemap.NewTable("mindray", []codemap.Entry{
		{DeviceCode: "Total Cholesterol", DeviceName: "Total Cholesterol", AnalyteCode: "CHOL", UnitFactor: fptr(1 / 38.67), DeviceUnit: "mg/dL"},
		{DeviceCode: "Triglycerides", AnalyteCode: "TRIG", UnitFactor: fptr(1 / 88.57), DeviceUnit: "mg/dL"},
	}, nil)
	e, ok := tbl.Lookup("", "Total Cholesterol")
	if !ok || e.AnalyteCode != "CHOL" {
		t.Fatalf("name lookup: %+v ok=%v", e, ok)
	}
	v, _ := tbl.UnitTransform("Triglycerides", "TRIG", "150")
	if v != "1.6936" {
		t.Fatalf("TRIG 150 => %q", v)
	}
}

func TestLipidMgDLToMmolL(t *testing.T) {
	if !codemap.NeedsMgDLToMmolL("CHOL", "mg/dL", "mmol/L") {
		t.Fatal("CHOL mg/dL → mmol/L should convert")
	}
	v, converted := codemap.ConvertValue("CHOL", "176", "mg/dL", "mmol/L")
	if !converted || v != "4.5513" {
		t.Fatalf("CHOL 176 mg/dL => %q converted=%v want 4.5513", v, converted)
	}
}

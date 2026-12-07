package labcatalog

import "testing"

func TestEmbeddedTRIGIsmmol(t *testing.T) {
	c, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	trig, ok := c.Analytes["TRIG"]
	if !ok || trig.RefMax != "1.7" || trig.BoundKind != "UPPER_ONLY" {
		t.Fatalf("embedded TRIG: %+v ok=%v", trig, ok)
	}
}

func TestApplyServerAnalytesReplacesCatalog(t *testing.T) {
	ApplyServerAnalytes([]ServerAnalyte{{
		Code: "TRIG", Unit: "mmol/L", RefMax: "1.7", BoundKind: "UPPER_ONLY",
		Label: Label{Az: "Triqliserid", Ru: "Триглицериды", En: "Triglycerides"},
	}})
	c, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	trig := c.Analytes["TRIG"]
	if trig.RefMax != "1.7" || trig.Unit != "mmol/L" {
		t.Fatalf("server TRIG: %+v", trig)
	}
	if _, ok := c.Analytes["CHOL"]; ok {
		t.Fatal("ApplyServerAnalytes should replace the full dictionary, not merge")
	}
}

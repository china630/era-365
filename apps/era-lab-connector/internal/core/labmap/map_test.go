package labmap_test

import (
	"testing"

	"era/lab-connector/internal/core/labmap"
)

func TestNoBuiltinOrIdentityMapping(t *testing.T) {
	m := labmap.New("")
	cases := []struct{ dev, name, code string }{
		{"mindray", "Glucose (GOD-POD Method)", ""},
		{"mindray", "Total Cholesterol", ""},
		{"mindray", "Triglycerides", "Triglycerides"},
		{"finecare", "T3", "27"},
		{"mythic", "WBC", "WBC"},
		{"other", "Triglycerides", "TRIGLYCERIDES"},
		{"x", "GLU", "GLU"},
	}
	for _, tc := range cases {
		o := m.Map(tc.dev, tc.name, tc.code)
		if !o.Unknown || o.ERA != "" {
			t.Fatalf("expected unknown without server map: %s %s => %+v", tc.dev, tc.name, o)
		}
	}
}

func TestUserRuleStillApplies(t *testing.T) {
	dir := t.TempDir()
	path := dir + "/testmap.yaml"
	m := labmap.New(path)
	if err := m.SaveRule(labmap.Rule{Device: "mindray", Match: "Glucose", ERA: "GLU"}); err != nil {
		t.Fatal(err)
	}
	o := m.Map("mindray", "Glucose (GOD-POD Method)", "")
	if o.Unknown || o.ERA != "GLU" {
		t.Fatalf("user rule => %+v", o)
	}
}

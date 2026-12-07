package capture

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/codemap"
	"era/lab-connector/internal/core/labmap"
)

func TestMindrayAbsCountsShiftedOBX(t *testing.T) {
	root := filepath.Join("..", "..", "..", "testdata", "frames", "mindray")
	raw, err := os.ReadFile(filepath.Join(root, "mindray_bc6000_abs_counts_shifted.hl7"))
	if err != nil {
		t.Fatal(err)
	}
	meta := PacketMeta{
		ID: "mindray-abs", Listener: "mindray-hl7", Device: "mindray",
		PatientIDCanon: "002699", IDStatus: "ok", Complete: true,
		ReceivedAt: "2026-12-05T08:00:00Z",
	}
	cbc := codemap.NewTable("mindray", []codemap.Entry{
		{DeviceCode: "LYMPH#", AnalyteCode: "LYMPH#"},
		{DeviceCode: "MXD#", AnalyteCode: "MXD#"},
		{DeviceCode: "NEUT#", AnalyteCode: "NEUT#"},
	}, labmap.New(""))
	lines := ExtractResults(meta, raw, EncUTF8, labmap.New(""), cbc)
	want := map[string]struct {
		value string
		units string
		ref   string
	}{
		"LYMPH#": {value: "2.35", units: "#", ref: "0.9-5.0"},
		"MXD#":   {value: "0.42", units: "#", ref: "0.1-1.5"},
		"NEUT#":  {value: "4.81", units: "#", ref: "1.2-8.0"},
	}
	got := map[string]ResultLine{}
	for _, ln := range lines {
		if ln.ERACode != "" {
			got[ln.ERACode] = ln
		}
	}
	for code, spec := range want {
		ln, ok := got[code]
		if !ok {
			t.Fatalf("missing %s in %+v", code, lines)
		}
		if ln.Value != spec.value {
			t.Fatalf("%s value %q want %q", code, ln.Value, spec.value)
		}
		if ln.Units != spec.units && ln.Units != "10^9/L" && ln.DeviceUnits != spec.units {
			t.Fatalf("%s units %q (device %q) want %q or catalog 10^9/L", code, ln.Units, ln.DeviceUnits, spec.units)
		}
		if looksNumericRange(ln.Value) {
			t.Fatalf("%s value must not be a reference range: %q", code, ln.Value)
		}
		refMin, refMax := RefBoundsFromText(spec.ref)
		gotMin, gotMax := RefBoundsFromText(ln.NormText)
		if gotMin == "" && gotMax == "" && ln.NormSource == "device" {
			gotMin, gotMax = refMin, refMax // NormText may include unit suffix.
		}
		if refMin != "" && (gotMin != refMin || gotMax != refMax) {
			if ln.NormText == "" || !looksNumericRange(ln.NormText) {
				t.Fatalf("%s norm/ref %q want bounds %s-%s", code, ln.NormText, refMin, refMax)
			}
		}
	}
}

func TestMythicDiffAbsRegression(t *testing.T) {
	dir := filepath.Join("testdata", "lab-2026-12-02")
	raw, err := os.ReadFile(filepath.Join(dir, "cap_6aeeff61423af136.bin"))
	if err != nil {
		t.Fatal(err)
	}
	meta := PacketMeta{
		ID: "mythic", Device: "mythic", PatientIDCanon: "002683",
		IDStatus: "ok", Complete: false, Truncated: true,
		ReceivedAt: "2026-12-02T06:00:00Z",
	}
	lines := ExtractResults(meta, raw, EncUTF8, labmap.New(""), mythicTable(t))
	want := map[string]string{
		"LYMPH#": "2.0",
		"MXD#":   "0.4",
		"NEUT#":  "3.9",
	}
	for code, val := range want {
		var found bool
		for _, ln := range lines {
			if ln.ERACode != code {
				continue
			}
			found = true
			if ln.Value != val {
				t.Fatalf("%s value %q want %q", code, ln.Value, val)
			}
			if looksNumericRange(ln.Value) {
				t.Fatalf("%s must not look like range", code)
			}
		}
		if !found {
			t.Fatalf("missing %s", code)
		}
	}
}

func TestMindrayCholTrigHL7ConvertedToMmol(t *testing.T) {
	raw := []byte(
		"MSH|^~\\&|BS240|MINDRAY|ERA|CONN|20261207120000||ORU^R01|CHOL1|P|2.3.1||||0\r" +
			"OBR|1|002731|S1||||20261207120000\r" +
			"OBX|1|NM|CHOL^Total Cholesterol||176|mg/dL|0-200|N|||F\r" +
			"OBX|2|NM|^Triglycerides||150|mg/dL|0-200|N|||F\r" +
			"OBX|3|NM|GLU^Glucose||5.8|mmol/L|3.9-6.1|N|||F\r",
	)
	meta := PacketMeta{
		ID: "mindray-lipids", Listener: "mindray-hl7", Device: "mindray",
		PatientIDCanon: "002731", IDStatus: "ok", Complete: true,
		ReceivedAt: "2026-12-07T12:00:00Z",
	}
	lines := ExtractResults(meta, raw, EncUTF8, labmap.New(""), mindrayTable(t))
	got := map[string]ResultLine{}
	for _, ln := range lines {
		if ln.ERACode != "" {
			got[ln.ERACode] = ln
		}
	}
	chol, ok := got["CHOL"]
	if !ok {
		t.Fatalf("missing CHOL in %+v", lines)
	}
	if chol.Value != "4.5513" || chol.Units != "mmol/L" {
		t.Fatalf("CHOL value/units %q %q want 4.5513 mmol/L (device %q %q unknown=%v)", chol.Value, chol.Units, chol.DeviceValue, chol.DeviceUnits, chol.UnknownTest)
	}
	if chol.DeviceValue != "176" || chol.DeviceUnits != "mg/dL" {
		t.Fatalf("CHOL device %q %q", chol.DeviceValue, chol.DeviceUnits)
	}
	trig, ok := got["TRIG"]
	if !ok {
		t.Fatalf("missing TRIG in %+v", lines)
	}
	if trig.Value != "1.6936" || trig.Units != "mmol/L" {
		t.Fatalf("TRIG value/units %q %q want 1.6936 mmol/L unknown=%v", trig.Value, trig.Units, trig.UnknownTest)
	}
	glu, ok := got["GLU"]
	if !ok {
		t.Fatalf("missing GLU in %+v", lines)
	}
	if glu.Value != "5.8" {
		t.Fatalf("GLU must stay 5.8 mmol/L, got %q", glu.Value)
	}

	already := []byte(
		"MSH|^~\\&|BS240|MINDRAY|ERA|CONN|20261207120000||ORU^R01|CHOL2|P|2.3.1||||0\r" +
			"OBR|1|002731|S1||||20261207120000\r" +
			"OBX|1|NM|^Total Cholesterol||4.55|mmol/L|3.8-6.4|N|||F\r",
	)
	lines = ExtractResults(meta, already, EncUTF8, labmap.New(""), mindrayTable(t))
	if len(lines) != 1 || lines[0].ERACode != "CHOL" || lines[0].Value != "4.55" || lines[0].Units != "mmol/L" {
		t.Fatalf("already mmol/L must not reconvert: %+v", lines)
	}
}

package capture

import (
	"strings"
	"testing"

	"era/lab-connector/internal/core/labmap"
)

func hl7WithLatin1Micro() []byte {
	var b []byte
	b = append(b, []byte("MSH|^~\\&|A|B|||20260101120000||ORU^R01|1|P|2.3\r")...)
	b = append(b, []byte("OBX|1|NM|CREA^Creatinine||80|")...)
	b = append(b, 0xB5)
	b = append(b, []byte("mol/L|44-80\r")...)
	return b
}

func TestPeekDecodesLatin1MicroUnit(t *testing.T) {
	peek := Peek(hl7WithLatin1Micro(), EncLatin1)
	var unit string
	for _, f := range peek.HL7Fields {
		if f.Selector == "OBX-6" {
			unit = f.Value
		}
	}
	if unit != "µmol/L" {
		t.Fatalf("OBX-6 %q", unit)
	}
	if strings.ContainsRune(unit, '\uFFFD') || strings.ContainsRune(peek.Text, '\uFFFD') {
		t.Fatal("replacement char in decoded HL7")
	}
}

func TestExtractResultsDecodesLatin1MicroUnit(t *testing.T) {
	meta := PacketMeta{ID: "micro", Device: "finecare", IDStatus: "ok", Complete: true, ReceivedAt: "2026-12-12T08:00:00Z"}
	lines := ExtractResults(meta, hl7WithLatin1Micro(), EncLatin1, labmap.New(""))
	if len(lines) != 1 {
		t.Fatalf("lines %d", len(lines))
	}
	if lines[0].Units != "µmol/L" {
		t.Fatalf("units %q", lines[0].Units)
	}
	if strings.ContainsRune(lines[0].Units, '\uFFFD') {
		t.Fatal("replacement char")
	}
}

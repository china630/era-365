package capture

import "testing"

func TestDecodeTextMicroFrom0xB5(t *testing.T) {
	raw := []byte("12.3 \xB5mol/L")
	got := DecodeText(raw, EncUTF8)
	if got != "12.3 µmol/L" {
		t.Fatalf("got %q", got)
	}
}

func TestDecodeTextValidUTF8MicroUnchanged(t *testing.T) {
	raw := []byte("12.3 µmol/L")
	got := DecodeText(raw, EncUTF8)
	if got != "12.3 µmol/L" {
		t.Fatalf("got %q", got)
	}
}

func TestNormalizeUnitMicro(t *testing.T) {
	if NormalizeUnitMicro("umol/L") != "µmol/L" {
		t.Fatal("umol")
	}
}
